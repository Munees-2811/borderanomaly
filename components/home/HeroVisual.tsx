import Image from "next/image";

import { PED2_BENCHMARK, PED2_CATALOG, findClip } from "@/lib/dataset";
import { formatPercent } from "@/lib/format";

const SHOWCASE = findClip("Test004") ?? PED2_CATALOG.clips[0]!;

function rocPath(width: number, height: number): string {
  return PED2_BENCHMARK.roc.map((p, i) => `${i === 0 ? "M" : "L"}${(p.fpr * width).toFixed(1)},${((1 - p.tpr) * height).toFixed(1)}`).join(" ");
}

/** Real UCSD Ped2 frame with its official anomaly annotation, plus the real benchmark ROC curve. */
export function HeroVisual() {
  const box = SHOWCASE.posterBoxes[0];

  return (
    <figure className="relative">
      <div aria-hidden="true" className="absolute -inset-10 -z-10 rounded-[3rem] bg-[radial-gradient(closest-side,rgb(34_200_229/0.18),transparent)] blur-2xl" />
      <div className="surface relative overflow-hidden p-3 sm:p-4">
        <div className="flex items-center justify-between px-2 pb-3 pt-1 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-fg-subtle">
          <span className="flex items-center gap-2">
            <span className="relative flex size-2" aria-hidden="true">
              <span className="absolute inline-flex size-full rounded-full bg-anomaly motion-safe:animate-pulse-ring" />
              <span className="relative inline-flex size-2 rounded-full bg-anomaly" />
            </span>
            Real CCTV · UCSD Ped2 · {SHOWCASE.id}
          </span>
          <span className="hidden sm:inline">Frame {SHOWCASE.posterFrame + 1}</span>
        </div>

        <div className="relative aspect-[3/2] overflow-hidden rounded-xl border border-white/[0.08] bg-black">
          <Image
            src={SHOWCASE.poster}
            alt="Real UCSD Ped2 surveillance frame: a vehicle has entered the pedestrian-only walkway"
            fill
            priority
            sizes="(min-width: 1024px) 560px, 100vw"
            className="object-cover"
          />
          {box ? (
            <div
              aria-hidden="true"
              className="absolute rounded-sm border-2 border-anomaly shadow-[0_0_24px_rgb(240_96_95/0.55)]"
              style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%` }}
            >
              <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-anomaly px-1.5 py-0.5 font-mono text-[0.62rem] font-semibold uppercase text-[#1a0b0b]">
                Anomaly · restricted zone
              </span>
            </div>
          ) : null}
          <div className="cctv-scanlines pointer-events-none absolute inset-0" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-signal-400/10 to-transparent motion-safe:animate-scan" />
        </div>

        <div className="mt-3 grid grid-cols-[1fr_1.1fr] gap-3">
          <div className="rounded-xl border border-white/[0.08] bg-ink-850/80 p-3">
            <p className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-fg-subtle">ROC · official labels</p>
            <svg viewBox="0 0 200 110" className="mt-2 block w-full" role="img" aria-label={`ROC curve, AUC ${PED2_BENCHMARK.frameAuc?.toFixed(2)}`}>
              <line x1="0" y1="110" x2="200" y2="0" stroke="#74829a" strokeDasharray="3 4" />
              <path d={`${rocPath(200, 110)} L200,110 L0,110 Z`} fill="#a594f9" fillOpacity="0.15" />
              <path d={rocPath(200, 110)} fill="none" stroke="#a594f9" strokeWidth="2" />
            </svg>
          </div>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.06]">
            {[
              { label: "Frame AUC", value: PED2_BENCHMARK.frameAuc?.toFixed(2) ?? "—" },
              { label: "Precision", value: formatPercent(PED2_BENCHMARK.precision ?? 0, 0) },
              { label: "Test frames", value: PED2_BENCHMARK.testFrames.toLocaleString() },
              { label: "PCA dims", value: `336→${PED2_BENCHMARK.components}` },
            ].map((item) => (
              <div key={item.label} className="flex flex-col justify-center gap-0.5 bg-ink-850 px-3 py-2">
                <dt className="text-[0.62rem] text-fg-subtle">{item.label}</dt>
                <dd className="font-mono text-sm font-semibold text-fg">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-fg-subtle">
        Real frame and official annotation from the UCSD Ped2 dataset. Metrics: all {PED2_BENCHMARK.testClips} test videos.
      </figcaption>
    </figure>
  );
}
