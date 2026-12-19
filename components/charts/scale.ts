export interface LinearScale {
  (value: number): number;
  domain: readonly [number, number];
  ticks: (count?: number) => number[];
}

/** Rounds a raw step to a "nice" 1/2/5 × 10ⁿ value for axis ticks. */
function niceStep(span: number, count: number): number {
  const raw = span / Math.max(count, 1);
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

export function linearScale(domain: readonly [number, number], range: readonly [number, number]): LinearScale {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0 || 1;
  const scale = ((value: number) => r0 + ((value - d0) / span) * (r1 - r0)) as LinearScale;
  Object.defineProperty(scale, "domain", { value: domain });
  scale.ticks = (count = 5) => {
    const step = niceStep(Math.abs(d1 - d0) || 1, count);
    const start = Math.ceil(Math.min(d0, d1) / step) * step;
    const out: number[] = [];
    for (let v = start; v <= Math.max(d0, d1) + step * 1e-6; v += step) out.push(Number(v.toFixed(10)));
    return out;
  };
  return scale;
}

/** Extent of values padded by a fraction of the span on both ends. */
export function paddedExtent(values: number[], padding = 0.08): [number, number] {
  if (values.length === 0) return [0, 1];
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  return [min - span * padding, max + span * padding];
}
