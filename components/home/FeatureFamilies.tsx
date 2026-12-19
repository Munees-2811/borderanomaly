import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { FEATURE_DIMENSION, FEATURE_FAMILIES, type FeatureFamilyInfo } from "@/lib/features";

const GROUP_STYLE: Record<FeatureFamilyInfo["group"], { badge: string; bar: string }> = {
  Appearance: { badge: "border-signal-400/30 bg-signal-400/[0.08] text-signal-300", bar: "bg-signal-400" },
  Gradient: { badge: "border-pca-400/30 bg-pca-400/[0.08] text-pca-300", bar: "bg-pca-400" },
  Motion: { badge: "border-routine/35 bg-routine/[0.1] text-[#a9d2fa]", bar: "bg-routine" },
};

export function FeatureFamilies() {
  const motionDims = FEATURE_FAMILIES.filter((f) => f.group === "Motion").reduce((sum, f) => sum + f.dims, 0);

  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            id="features-title"
            eyebrow="Stage 01 · Feature space"
            title={
              <>
                A <span className="font-mono text-signal-300">{FEATURE_DIMENSION}</span>-dimensional view of every
                moment
              </>
            }
            description="Each temporal window is described by what the scene looks like and how it moves. Motion dominates the descriptor because border-crossing patterns are, above all, unusual movement."
          />
          <div className="surface flex shrink-0 flex-col gap-3 p-5 lg:w-80">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-fg-subtle">Descriptor composition</p>
            <div className="flex h-3 overflow-hidden rounded-full bg-ink-700" role="img" aria-label={`Motion features make up ${motionDims} of ${FEATURE_DIMENSION} dimensions`}>
              {FEATURE_FAMILIES.map((family) => (
                <span
                  key={family.key}
                  className={`${GROUP_STYLE[family.group].bar} h-full border-r-2 border-ink-800 last:border-r-0`}
                  style={{ width: `${(family.dims / FEATURE_DIMENSION) * 100}%` }}
                />
              ))}
            </div>
            <p className="text-sm text-fg-muted">
              <span className="font-mono text-fg">{motionDims}</span> of {FEATURE_DIMENSION} dimensions encode motion.
            </p>
          </div>
        </div>

        <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURE_FAMILIES.map((family, index) => {
            const style = GROUP_STYLE[family.group];
            return (
              <Reveal as="li" key={family.key} delay={(index % 4) * 70}>
                <article className="surface flex h-full flex-col gap-4 p-6 transition-transform duration-300 hover:-translate-y-0.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className={`rounded-full border px-2.5 py-1 font-mono text-[0.65rem] uppercase tracking-[0.12em] ${style.badge}`}>
                      {family.group}
                    </span>
                    <span className="font-mono text-sm text-fg-muted">
                      <span className="text-fg">{family.dims}</span> dims
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold tracking-tight">{family.label}</h3>
                  <p className="text-sm leading-relaxed text-fg-muted">{family.description}</p>
                </article>
              </Reveal>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
