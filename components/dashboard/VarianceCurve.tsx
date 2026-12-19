import { useId } from "react";

interface VarianceCurveProps {
  cumulative: number[];
  components: number;
  retained: number;
}

const W = 520;
const H = 210;
const M = { top: 14, right: 16, bottom: 30, left: 42 };

export function VarianceCurve({ cumulative, components, retained }: VarianceCurveProps) {
  const titleId = useId();
  const n = cumulative.length;
  const x = (i: number) => M.left + (i / Math.max(n - 1, 1)) * (W - M.left - M.right);
  const y = (v: number) => H - M.bottom - v * (H - M.top - M.bottom);
  const line = cumulative.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const kx = x(components - 1);
  const xTicks = [1, 20, 40, 60, 80, 100, 120].filter((t) => t <= n);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-labelledby={titleId}>
      <title id={titleId}>{`Cumulative explained variance: ${components} principal components retain ${(retained * 100).toFixed(1)}% of routine-footage variance.`}</title>
      <defs>
        <linearGradient id="variance-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#00f0ff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#00f0ff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <line x1={M.left} x2={W - M.right} y1={y(v)} y2={y(v)} stroke="rgb(148 163 184 / 0.1)" />
          <text x={M.left - 8} y={y(v) + 3} textAnchor="end" fontSize="10" fill="#7f8fae" className="font-mono">
            {Math.round(v * 100)}%
          </text>
        </g>
      ))}
      {xTicks.map((t) => (
        <text key={t} x={x(t - 1)} y={H - 10} textAnchor="middle" fontSize="10" fill="#7f8fae" className="font-mono">
          {t}
        </text>
      ))}
      <path d={area} fill="url(#variance-fill)" />
      <path d={line} fill="none" stroke="#00f0ff" strokeWidth="2" strokeLinejoin="round" />
      <line x1={kx} x2={kx} y1={M.top} y2={y(0)} stroke="#c4b8ff" strokeDasharray="3 4" />
      <circle cx={kx} cy={y(retained)} r="4.5" fill="#00f0ff" stroke="#0b1120" strokeWidth="2" />
      <text x={kx - 8} y={y(retained) + 18} textAnchor="end" fontSize="10.5" fill="#d6e0f0" className="font-mono">
        {`${components} PCs → ${(retained * 100).toFixed(1)}%`}
      </text>
    </svg>
  );
}
