import Image from "next/image";

import { RocChart } from "@/components/charts/RocChart";
import { MetricTiles } from "@/components/lab/results/MetricTiles";
import { ButtonLink } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { DATASET_CITATION, PED2_BENCHMARK, PED2_CATALOG, clipLabel, findClip } from "@/lib/dataset";
import { formatPercent } from "@/lib/format";

const ANOMALY_EXAMPLE = findClip("Test002") ?? PED2_CATALOG.clips[0]!;

const REASONS: readonly { icon: IconName; title: string; text: string }[] = [
  {
    icon: "eye",
    title: "Fixed, elevated camera",
    text: "A static camera overlooks one zone — the same viewpoint as a perimeter or watch-tower camera.",
  },
  {
    icon: "shield",
    title: "Restricted-zone rule",
    text: "Only pedestrians belong on the walkway. Bicycles, skateboards, carts and vehicles entering it are intrusions.",
  },
  {
    icon: "check",
    title: "Real, unstaged events",
    text: "Anomalies occurred naturally and are labelled frame by frame, so detection can be measured honestly.",
  },
  {
    icon: "lock",
    title: "Border footage is classified",
    text: "Real border surveillance video is never published. Public CCTV benchmarks are the accepted stand-in for research.",
  },
];

export function ValidationSection() {
  const weakest = [...PED2_BENCHMARK.clips]
    .filter((clip) => clip.recall !== null)
    .sort((a, b) => (a.recall ?? 0) - (b.recall ?? 0))
    .slice(0, 2);
  const operating =
    PED2_BENCHMARK.falsePositiveRate !== null && PED2_BENCHMARK.recall !== null
      ? { fpr: PED2_BENCHMARK.falsePositiveRate, tpr: PED2_BENCHMARK.recall }
      : null;

  return (
    <section id="validation" aria-labelledby="validation-title" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          id="validation-title"
          eyebrow="Real-world validation"
          title="Tested on real surveillance footage, not simulations"
          description={`The pipeline runs on the UCSD Ped2 anomaly detection dataset: ${(
            PED2_CATALOG.trainFrames + PED2_CATALOG.testFrames
          ).toLocaleString()} real frames from a fixed CCTV camera, with official frame-level ground truth.`}
        />

        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          <Reveal className="surface flex flex-col gap-5 p-5 sm:p-6">
            <div className="grid grid-cols-2 gap-3">
              <figure className="flex flex-col gap-2">
                <div className="relative aspect-[3/2] overflow-hidden rounded-lg border border-white/10">
                  <Image src="/datasets/ped2/train-routine.jpg" alt="Routine activity: pedestrians only on the walkway" fill sizes="(min-width: 1024px) 280px, 50vw" className="object-cover" />
                </div>
                <figcaption className="flex items-center gap-1.5 text-xs text-fg-muted">
                  <span className="size-2 rounded-full bg-routine" aria-hidden="true" />
                  Routine — training footage
                </figcaption>
              </figure>
              <figure className="flex flex-col gap-2">
                <div className="relative aspect-[3/2] overflow-hidden rounded-lg border border-white/10">
                  <Image src={ANOMALY_EXAMPLE.poster} alt="Anomaly: a cyclist enters the pedestrian-only walkway" fill sizes="(min-width: 1024px) 280px, 50vw" className="object-cover" />
                  {ANOMALY_EXAMPLE.posterBoxes.map((box, i) => (
                    <span
                      key={i}
                      aria-hidden="true"
                      className="absolute rounded-sm border-2 border-anomaly"
                      style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%` }}
                    />
                  ))}
                </div>
                <figcaption className="flex items-center gap-1.5 text-xs text-fg-muted">
                  <span className="size-2 rounded-full bg-anomaly" aria-hidden="true" />
                  Anomaly — {clipLabel(ANOMALY_EXAMPLE.id)}
                </figcaption>
              </figure>
            </div>

            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.06] text-sm">
              {[
                { label: "Normal-only training videos", value: `${PED2_CATALOG.trainClips} · ${PED2_CATALOG.trainFrames.toLocaleString()} frames` },
                { label: "Test videos with intrusions", value: `${PED2_CATALOG.testClips} · ${PED2_CATALOG.testFrames.toLocaleString()} frames` },
                { label: "Labelled anomalous frames", value: PED2_BENCHMARK.anomalousFrames.toLocaleString() },
                { label: "Camera", value: `Fixed · ${PED2_CATALOG.nativeWidth}×${PED2_CATALOG.nativeHeight} · ${PED2_CATALOG.fps} fps` },
              ].map((item) => (
                <div key={item.label} className="flex flex-col gap-1 bg-ink-850 p-3.5">
                  <dt className="text-xs text-fg-subtle">{item.label}</dt>
                  <dd className="font-mono text-sm text-fg">{item.value}</dd>
                </div>
              ))}
            </dl>
          </Reveal>

          <Reveal delay={90} className="flex flex-col gap-4">
            <h3 className="text-lg font-semibold tracking-tight">Why this dataset stands in for a border camera</h3>
            <ul className="grid gap-3 sm:grid-cols-2">
              {REASONS.map((reason) => (
                <li key={reason.title} className="surface flex flex-col gap-3 p-5">
                  <span className="flex size-9 items-center justify-center rounded-lg border border-signal-400/25 bg-signal-400/[0.08] text-signal-300">
                    <Icon name={reason.icon} className="size-4" />
                  </span>
                  <p className="text-sm font-medium text-fg">{reason.title}</p>
                  <p className="text-sm leading-relaxed text-fg-muted">{reason.text}</p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <Reveal className="surface mt-6 flex flex-col gap-8 p-5 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h3 className="text-xl font-semibold tracking-tight">Results on all {PED2_BENCHMARK.testClips} test videos</h3>
              <p className="mt-2 text-sm leading-relaxed text-fg-muted">
                Routine learned from the training videos only; {PED2_BENCHMARK.components} principal components (
                {formatPercent(PED2_BENCHMARK.retainedVariance)} variance), {PED2_BENCHMARK.clusters} HDBSCAN routine clusters, label −1
                when z &gt; {PED2_BENCHMARK.params.zThreshold}. Measured frame by frame against the official labels.
              </p>
            </div>
            <ButtonLink href="/lab" variant="secondary" size="sm">
              Re-run it in the Lab
              <Icon name="arrowRight" className="size-4" />
            </ButtonLink>
          </div>
          <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-start">
            <MetricTiles metrics={PED2_BENCHMARK} />
            <RocChart points={PED2_BENCHMARK.roc} auc={PED2_BENCHMARK.frameAuc} operating={operating} />
          </div>
        </Reveal>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <Reveal className="rounded-2xl border border-caution/25 bg-caution/[0.05] p-6">
            <h3 className="flex items-center gap-2 text-base font-semibold text-fg">
              <Icon name="info" className="size-5 text-caution" />
              Honest limitations
            </h3>
            <ul className="mt-4 flex flex-col gap-2.5 text-sm leading-relaxed text-fg-muted">
              <li>
                At the default threshold the system favours few false alarms: {formatPercent(PED2_BENCHMARK.precision ?? 0, 0)} of alerts
                are real, while {formatPercent(PED2_BENCHMARK.recall ?? 0, 0)} of anomalous frames are caught. Lowering the threshold
                trades precision for recall.
              </li>
              <li>
                Performance varies by scene: weakest recall on {weakest.map((clip) => clipLabel(clip.clipId)).join(" and ")}, where a
                single cyclist moves inside a dense crowd and barely changes the scene&rsquo;s overall motion.
              </li>
              <li>
                A walkway is not a border. A deployed system must learn routine activity from each border camera&rsquo;s own normal
                footage and be re-baselined for seasons, lighting and weather.
              </li>
            </ul>
          </Reveal>
          <Reveal delay={90} className="surface p-6">
            <h3 className="font-mono text-xs uppercase tracking-[0.14em] text-fg-subtle">Dataset citation</h3>
            <p className="mt-3 text-sm leading-relaxed text-fg">
              {DATASET_CITATION.authors}. &ldquo;{DATASET_CITATION.title}.&rdquo; <em>{DATASET_CITATION.venue}</em>.
            </p>
            <p className="mt-2 text-xs text-fg-muted">{DATASET_CITATION.source}. Used for academic research.</p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
