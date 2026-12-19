import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { FEATURE_DIMENSION, FEATURE_FAMILIES } from "@/lib/features";
import { DEFAULT_PARAMS } from "@/lib/types";

interface Stage {
  step: string;
  title: string;
  summary: string;
  accent: "signal" | "pca" | "anomaly";
  points: { label: string; detail: string }[];
  formula: string;
}

const STAGES: readonly Stage[] = [
  {
    step: "01",
    title: "Extract high-dimensional features",
    summary:
      "Every CCTV clip is sampled into grayscale frames and cut into overlapping 0.8-second windows. Each window becomes one fixed-length descriptor of appearance and motion.",
    accent: "signal",
    points: [
      { label: "Sampling", detail: "UCSD Ped2: 120 × 80 grayscale at 10 fps · uploads: 128 × 72 at 2–10 fps" },
      {
        label: "Windows",
        detail: `${DEFAULT_PARAMS.window}-frame segments with a stride of ${DEFAULT_PARAMS.stride} frames`,
      },
      { label: "Descriptor", detail: `${FEATURE_FAMILIES.length} feature families → ${FEATURE_DIMENSION} dimensions` },
    ],
    formula: `x_i ∈ ℝ^${FEATURE_DIMENSION}`,
  },
  {
    step: "02",
    title: "Reduce with PCA, keep anomaly-relevant variance",
    summary:
      "PCA is fitted on routine footage only. Features are z-scored with routine statistics, so motion that is normally silent — like movement into a restricted zone — carries full weight when it appears.",
    accent: "pca",
    points: [
      { label: "Standardise", detail: "z = (x − μ) / σ using routine-footage statistics" },
      {
        label: "Select k",
        detail: `smallest k with cumulative explained variance ≥ ${Math.round(DEFAULT_PARAMS.varianceThreshold * 100)}%`,
      },
      {
        label: "Verify",
        detail: "share of anomalous deviation from routine that survives projection is reported",
      },
    ],
    formula: "Z = UΣVᵀ  →  T = Z·V_k",
  },
  {
    step: "03",
    title: "Cluster with HDBSCAN: routine vs. anomalous",
    summary:
      "HDBSCAN finds dense clusters of normal behaviour in routine footage and leaves sparse points as noise. New footage is projected into the same space; segments outside every routine cluster get the label −1 — anomalous crossing patterns.",
    accent: "anomaly",
    points: [
      { label: "Cluster", detail: "HDBSCAN density clustering (min cluster size 25, min samples 5)" },
      {
        label: "Routine",
        detail: "clusters learned from normal-only footage of the same camera",
      },
      {
        label: "Anomaly",
        detail: `label −1 when the k-NN outlier score exceeds z = ${DEFAULT_PARAMS.zThreshold}`,
      },
    ],
    formula: "z_i = (d_k(i) − median) / (1.4826 · MAD) > τ ⇒ −1",
  },
];

const ACCENTS: Record<Stage["accent"], { ring: string; text: string; dot: string; glow: string }> = {
  signal: {
    ring: "border-signal-400/30",
    text: "text-signal-300",
    dot: "bg-signal-400",
    glow: "from-signal-400/15",
  },
  pca: { ring: "border-pca-400/30", text: "text-pca-300", dot: "bg-pca-400", glow: "from-pca-400/15" },
  anomaly: {
    ring: "border-anomaly/35",
    text: "text-anomaly-soft",
    dot: "bg-anomaly",
    glow: "from-anomaly/15",
  },
};

export function PipelineSection() {
  return (
    <section
      id="pipeline"
      aria-labelledby="pipeline-title"
      className="relative scroll-mt-20 border-y border-white/[0.06] bg-ink-950/60 py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          id="pipeline-title"
          eyebrow="Methodology"
          title="From pixels to patterns"
          description="A transparent, fully unsupervised workflow. Nothing is trained on labelled incidents — routine footage from the camera itself defines what counts as unusual."
        />

        <ol className="relative mt-16 flex flex-col gap-6">
          <span
            aria-hidden="true"
            className="absolute bottom-10 left-[1.6rem] top-10 hidden w-px bg-gradient-to-b from-signal-400/40 via-pca-400/40 to-anomaly/40 md:block"
          />
          {STAGES.map((stage, index) => {
            const accent = ACCENTS[stage.accent];
            return (
              <Reveal as="li" key={stage.step} delay={index * 80} className="relative md:pl-20">
                <span
                  aria-hidden="true"
                  className={`absolute left-0 top-8 hidden size-[3.25rem] items-center justify-center rounded-2xl border bg-ink-900 font-mono text-sm font-semibold md:flex ${accent.ring} ${accent.text}`}
                >
                  {stage.step}
                </span>
                <article className="surface relative overflow-hidden p-7 sm:p-9">
                  <div
                    aria-hidden="true"
                    className={`absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r ${accent.glow} to-transparent opacity-60`}
                  />
                  <div className="relative grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
                    <div className="flex flex-col gap-4">
                      <p className={`font-mono text-xs uppercase tracking-[0.14em] md:hidden ${accent.text}`}>
                        Stage {stage.step}
                      </p>
                      <h3 className="text-balance text-2xl font-semibold tracking-tight">{stage.title}</h3>
                      <p className="text-pretty leading-relaxed text-fg-muted">{stage.summary}</p>
                      <p className="mt-2 w-fit rounded-lg border border-white/[0.08] bg-ink-950/70 px-4 py-2.5 font-mono text-sm text-fg">
                        {stage.formula}
                      </p>
                    </div>
                    <dl className="flex flex-col divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-ink-950/40">
                      {stage.points.map((point) => (
                        <div key={point.label} className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:gap-6">
                          <dt className="flex w-28 shrink-0 items-center gap-2 font-mono text-xs uppercase tracking-[0.12em] text-fg-subtle">
                            <span className={`size-1.5 rounded-full ${accent.dot}`} aria-hidden="true" />
                            {point.label}
                          </dt>
                          <dd className="text-sm leading-relaxed text-fg">{point.detail}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
