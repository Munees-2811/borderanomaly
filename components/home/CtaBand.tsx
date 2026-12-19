import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

export function CtaBand() {
  return (
    <section aria-labelledby="cta-title" className="py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="relative isolate overflow-hidden rounded-[2rem] border border-white/[0.08] bg-ink-850 px-6 py-14 text-center sm:px-12 sm:py-20">
          <div className="bg-grid absolute inset-0 -z-10 opacity-70" />
          <div className="absolute left-1/2 top-0 -z-10 h-80 w-[48rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(34_200_229/0.25),transparent)]" />
          <p className="eyebrow">Analysis Lab</p>
          <h2 id="cta-title" className="mx-auto mt-4 max-w-2xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            Run the full pipeline on real CCTV footage — or your own camera
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-pretty text-fg-muted">
            Pick any of the 12 real test videos, tune the variance target and alert threshold, and compare every alert with
            the official ground truth.
          </p>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <ButtonLink href="/lab" size="lg">
              Open the Lab
              <Icon name="arrowRight" className="size-4" />
            </ButtonLink>
            <ButtonLink href="/overview#pipeline" size="lg" variant="secondary">
              Review methodology
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}
