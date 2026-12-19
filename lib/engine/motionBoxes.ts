/**
 * Real motion regions from consecutive frames: blurred absolute difference → threshold →
 * dilation → 4-connected components → bounding boxes (normalised 0..1 coordinates).
 */

export type MotionBox = [x: number, y: number, w: number, h: number];

const DIFF_THRESHOLD = 0.06;
const MIN_AREA = 6;
const MAX_BOXES = 8;

export function motionBoxes(previous: Float32Array, current: Float32Array, width: number, height: number): MotionBox[] {
  const n = width * height;
  const mask = new Uint8Array(n);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const i = (y + dy) * width + x + dx;
          sum += Math.abs(current[i]! - previous[i]!);
        }
      }
      if (sum / 9 > DIFF_THRESHOLD) mask[y * width + x] = 1;
    }
  }

  // One-pixel dilation joins the fragments of a single moving object.
  const dilated = new Uint8Array(n);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!mask[y * width + x]) continue;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const yy = y + dy;
          const xx = x + dx;
          if (yy >= 0 && yy < height && xx >= 0 && xx < width) dilated[yy * width + xx] = 1;
        }
      }
    }
  }

  const visited = new Uint8Array(n);
  const stack = new Int32Array(n);
  const boxes: { box: MotionBox; area: number }[] = [];
  for (let start = 0; start < n; start += 1) {
    if (!dilated[start] || visited[start]) continue;
    let top = 0;
    stack[top++] = start;
    visited[start] = 1;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let area = 0;
    while (top > 0) {
      const i = stack[--top]!;
      const x = i % width;
      const y = (i - x) / width;
      area += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const neighbours = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, y > 0 ? i - width : -1, y < height - 1 ? i + width : -1];
      for (const j of neighbours) {
        if (j >= 0 && dilated[j] && !visited[j]) {
          visited[j] = 1;
          stack[top++] = j;
        }
      }
    }
    if (area >= MIN_AREA) {
      boxes.push({
        box: [minX / width, minY / height, (maxX - minX + 1) / width, (maxY - minY + 1) / height],
        area,
      });
    }
  }
  return boxes
    .sort((a, b) => b.area - a.area)
    .slice(0, MAX_BOXES)
    .map((entry) => entry.box);
}
