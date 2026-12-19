import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PED2_BENCHMARK, PED2_CATALOG } from "@/lib/dataset";
import { FEATURE_DIMENSION } from "@/lib/features";
import { SITE } from "@/lib/site";

import { HeroVisual } from "./HeroVisual";

const HIGHLIGHTS = [
  { value: `${(PED2_CATALOG.trainFrames + PED2_CATALOG.testFrames).toLocaleString()}`, label: "real CCTV frames (UCSD Ped2)" },
  { value: `${FEATURE_DIMENSION}-D → ${PED2_BENCHMARK.components}`, label: "features compressed by PCA" },
  { value: `AUC ${PED2_BENCHMARK.frameAuc?.toFixed(2) ?? "—"}`, label: "against official frame labels" },
] as const;

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden">
      <div className="bg-grid absolute inset-0 -z-10" />
      <div className="absolute left-1/2 top-[-12rem] -z-10 h-[36rem] w-[64rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(34_200_229/0.16),transparent)]" />
      <div className="absolute right-[-10rem] top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(closest-side,rgb(139_124_246/0.14),transparent)]" />

      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-12 sm:px-8 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pb-28 lg:pt-20">
        <div className="flex flex-col items-start">
          <p className="inline-flex items-center gap-2 rounded-full border border-signal-400/25 bg-signal-400/[0.07] px-3.5 py-1.5 font-mono text-[0.7rem] uppercase tracking-[0.14em] text-signal-300">
            <span className="size-1.5 rounded-full bg-signal-400" />
            {SITE.discipline} · {SITE.university}
          </p>

          <h1 id="hero-title" className="mt-6 text-balance text-4xl font-semibold leading-[1.06] tracking-tight sm:text-5xl lg:text-[3.6rem]">
            <span className="text-gradient">{SITE.headline}</span>
          </h1>
          <p className="mt-4 text-balance text-xl font-medium tracking-tight text-fg-muted sm:text-2xl">{SITE.subheadline}</p>

          <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-fg-muted sm:text-lg">
            A fixed camera learns what routine activity looks like, then flags anything that falls outside it. Built and
            validated on real surveillance footage with naturally occurring intrusions into a restricted zone — no labels
            used for learning.
          </p>

          <div className="mt-9 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <ButtonLink href="/" size="lg">
              Open live dashboard
              <Icon name="arrowRight" className="size-4" />
            </ButtonLink>
            <ButtonLink href="/overview#validation" size="lg" variant="secondary">
              See real-world results
              <Icon name="arrowDown" className="size-4" />
            </ButtonLink>
          </div>

          <dl className="mt-12 grid w-full grid-cols-1 gap-px overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.06] sm:grid-cols-3">
            {HIGHLIGHTS.map((item) => (
              <div key={item.label} className="flex flex-col gap-1 bg-ink-900/90 px-5 py-4">
                <dt className="order-2 text-xs leading-snug text-fg-subtle">{item.label}</dt>
                <dd className="order-1 font-mono text-lg font-semibold text-fg">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <HeroVisual />
      </div>
    </section>
  );
}
