/**
 * TypeScript port of api/_lib/features.py — must stay numerically equivalent.
 *
 * A window of grayscale frames (values 0..1, row-major height × width) becomes a 336-D
 * descriptor: cell intensity (48) · cell texture (48) · HOG (36) · mean motion energy (48) ·
 * peak motion energy (48) · global motion (4) · Lucas–Kanade flow u,v (96) · flow directions (8).
 */

export interface FeatureConfig {
  width: number;
  height: number;
  gridCols: number;
  gridRows: number;
  hogBins: number;
  flowBins: number;
  motionThreshold: number;
  lkRegularisation: number;
}

type Frame = Float32Array;

function edges(length: number, parts: number): Int32Array {
  const out = new Int32Array(parts + 1);
  for (let i = 0; i <= parts; i += 1) out[i] = Math.floor((i * length) / parts);
  return out;
}

/** np.gradient along one axis of a 2-D image: central differences inside, one-sided at the borders. */
function gradient(frame: Frame, width: number, height: number): { gx: Float64Array; gy: Float64Array } {
  const gx = new Float64Array(width * height);
  const gy = new Float64Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      const i = row + x;
      gx[i] =
        x === 0 ? frame[i + 1]! - frame[i]!
        : x === width - 1 ? frame[i]! - frame[i - 1]!
        : (frame[i + 1]! - frame[i - 1]!) / 2;
      gy[i] =
        y === 0 ? frame[i + width]! - frame[i]!
        : y === height - 1 ? frame[i]! - frame[i - width]!
        : (frame[i + width]! - frame[i - width]!) / 2;
    }
  }
  return { gx, gy };
}

/** 3×3 mean filter with edge replication (np.pad mode="edge"). */
function boxBlur(frame: Frame, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = Math.min(height - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = Math.min(width - 1, Math.max(0, x + dx));
          sum += frame[yy * width + xx]!;
        }
      }
      out[y * width + x] = sum / 9;
    }
  }
  return out;
}

export function featureDimension(config: FeatureConfig): number {
  const cells = config.gridCols * config.gridRows;
  return cells * 2 + config.hogBins * 4 + cells * 2 + 4 + cells * 2 + config.flowBins;
}

/** Compute the descriptor for one temporal window. Also returns mean global motion energy. */
export function windowDescriptor(window: readonly Frame[], config: FeatureConfig): { descriptor: Float64Array; motion: number } {
  const { width, height, gridCols, gridRows, hogBins, flowBins, motionThreshold, lkRegularisation } = config;
  const cells = gridCols * gridRows;
  const rowEdges = edges(height, gridRows);
  const colEdges = edges(width, gridCols);
  const t = window.length;
  const out = new Float64Array(featureDimension(config));
  let o = 0;

  // --- Appearance (middle frame) -------------------------------------------------------
  const middle = window[Math.floor(t / 2)]!;
  const cellMean = new Float64Array(cells);
  const cellStd = new Float64Array(cells);
  for (let r = 0; r < gridRows; r += 1) {
    for (let c = 0; c < gridCols; c += 1) {
      let sum = 0;
      let count = 0;
      for (let y = rowEdges[r]!; y < rowEdges[r + 1]!; y += 1) {
        for (let x = colEdges[c]!; x < colEdges[c + 1]!; x += 1) {
          sum += middle[y * width + x]!;
          count += 1;
        }
      }
      const mean = sum / count;
      let sq = 0;
      for (let y = rowEdges[r]!; y < rowEdges[r + 1]!; y += 1) {
        for (let x = colEdges[c]!; x < colEdges[c + 1]!; x += 1) {
          const d = middle[y * width + x]! - mean;
          sq += d * d;
        }
      }
      cellMean[r * gridCols + c] = mean;
      cellStd[r * gridCols + c] = Math.sqrt(sq / count);
    }
  }
  out.set(cellMean, o);
  o += cells;
  out.set(cellStd, o);
  o += cells;

  // --- HOG per quadrant ------------------------------------------------------------------
  {
    const { gx, gy } = gradient(middle, width, height);
    const hy = Math.floor(height / 2);
    const hx = Math.floor(width / 2);
    const quadrants: [number, number, number, number][] = [
      [0, hy, 0, hx],
      [0, hy, hx, width],
      [hy, height, 0, hx],
      [hy, height, hx, width],
    ];
    for (const [y0, y1, x0, x1] of quadrants) {
      const hist = new Float64Array(hogBins);
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const i = y * width + x;
          const magnitude = Math.hypot(gx[i]!, gy[i]!);
          let orientation = Math.atan2(gy[i]!, gx[i]!) % Math.PI;
          if (orientation < 0) orientation += Math.PI;
          const bin = Math.min(Math.floor((orientation / Math.PI) * hogBins), hogBins - 1);
          hist[bin] = hist[bin]! + magnitude;
        }
      }
      let norm = 0;
      for (const v of hist) norm += v * v;
      norm = Math.sqrt(norm);
      for (let b = 0; b < hogBins; b += 1) out[o + b] = norm > 1e-8 ? hist[b]! / norm : hist[b]!;
      o += hogBins;
    }
  }

  // --- Motion energy ---------------------------------------------------------------------
  const pairs = t - 1;
  const cellEnergy = new Float64Array(pairs * cells); // [pair][cell]
  const perFrame = new Float64Array(pairs);
  let active = 0;
  const pixels = width * height;
  for (let p = 0; p < pairs; p += 1) {
    const a = window[p]!;
    const b = window[p + 1]!;
    let total = 0;
    for (let i = 0; i < pixels; i += 1) {
      const d = Math.abs(b[i]! - a[i]!);
      total += d;
      if (d > motionThreshold) active += 1;
    }
    perFrame[p] = total / pixels;
    for (let r = 0; r < gridRows; r += 1) {
      for (let c = 0; c < gridCols; c += 1) {
        let sum = 0;
        let count = 0;
        for (let y = rowEdges[r]!; y < rowEdges[r + 1]!; y += 1) {
          for (let x = colEdges[c]!; x < colEdges[c + 1]!; x += 1) {
            sum += Math.abs(b[y * width + x]! - a[y * width + x]!);
            count += 1;
          }
        }
        cellEnergy[p * cells + r * gridCols + c] = sum / count;
      }
    }
  }
  for (let k = 0; k < cells; k += 1) {
    let sum = 0;
    let peak = -Infinity;
    for (let p = 0; p < pairs; p += 1) {
      const v = cellEnergy[p * cells + k]!;
      sum += v;
      if (v > peak) peak = v;
    }
    out[o + k] = sum / pairs;
    out[o + cells + k] = peak;
  }
  o += cells * 2;

  let meanMotion = 0;
  let maxMotion = -Infinity;
  for (const v of perFrame) {
    meanMotion += v;
    if (v > maxMotion) maxMotion = v;
  }
  meanMotion /= pairs;
  let variance = 0;
  for (const v of perFrame) variance += (v - meanMotion) ** 2;
  out[o] = meanMotion;
  out[o + 1] = Math.sqrt(variance / pairs);
  out[o + 2] = maxMotion;
  out[o + 3] = active / (pairs * pixels);
  o += 4;

  // --- Lucas–Kanade flow per cell (on blurred frames) ------------------------------------
  const blurred = window.map((frame) => boxBlur(frame, width, height));
  const flowSum = new Float64Array(cells * 2);
  const direction = new Float64Array(flowBins);
  const mid = new Float32Array(pixels);
  for (let p = 0; p < pairs; p += 1) {
    const a = blurred[p]!;
    const b = blurred[p + 1]!;
    for (let i = 0; i < pixels; i += 1) mid[i] = (a[i]! + b[i]!) / 2;
    const { gx: ix, gy: iy } = gradient(mid, width, height);
    for (let r = 0; r < gridRows; r += 1) {
      for (let c = 0; c < gridCols; c += 1) {
        let sxx = 0;
        let syy = 0;
        let sxy = 0;
        let sxt = 0;
        let syt = 0;
        for (let y = rowEdges[r]!; y < rowEdges[r + 1]!; y += 1) {
          for (let x = colEdges[c]!; x < colEdges[c + 1]!; x += 1) {
            const i = y * width + x;
            const gxv = ix[i]!;
            const gyv = iy[i]!;
            const it = b[i]! - a[i]!;
            sxx += gxv * gxv;
            syy += gyv * gyv;
            sxy += gxv * gyv;
            sxt += gxv * it;
            syt += gyv * it;
          }
        }
        sxx += lkRegularisation;
        syy += lkRegularisation;
        let det = sxx * syy - sxy * sxy;
        if (Math.abs(det) < 1e-9) det = 1e-9;
        const u = Math.min(4, Math.max(-4, (-syy * sxt + sxy * syt) / det));
        const v = Math.min(4, Math.max(-4, (sxy * sxt - sxx * syt) / det));
        const k = r * gridCols + c;
        const weight = Math.min(1, Math.max(0, cellEnergy[p * cells + k]! / motionThreshold));
        flowSum[k * 2] = flowSum[k * 2]! + u * weight;
        flowSum[k * 2 + 1] = flowSum[k * 2 + 1]! + v * weight;
        const magnitude = Math.hypot(u, v) * weight;
        let angle = Math.atan2(v, u) % (2 * Math.PI);
        if (angle < 0) angle += 2 * Math.PI;
        const bin = Math.min(Math.floor((angle / (2 * Math.PI)) * flowBins), flowBins - 1);
        direction[bin] = direction[bin]! + magnitude;
      }
    }
  }
  for (let k = 0; k < cells * 2; k += 1) out[o + k] = flowSum[k]! / pairs;
  o += cells * 2;

  let directionTotal = 0;
  for (const v of direction) directionTotal += v;
  for (let b = 0; b < flowBins; b += 1) out[o + b] = directionTotal > 1e-8 ? direction[b]! / directionTotal : direction[b]!;

  return { descriptor: out, motion: meanMotion };
}
