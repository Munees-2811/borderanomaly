import { Fragment } from "react";

import { Icon, type IconName } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";

interface Node {
  icon: IconName;
  tier: string;
  title: string;
  items: string[];
}

const NODES: readonly Node[] = [
  {
    icon: "film",
    tier: "Browser",
    title: "Frame sampling",
    items: ["Live PCA + HDBSCAN engine in a Web Worker", "Samples camera frames at 10 fps", "Decodes uploaded clips locally"],
  },
  {
    icon: "cpu",
    tier: "Python · Vercel Function",
    title: "Analysis engine",
    items: ["Feature extraction (NumPy)", "PCA + HDBSCAN routine model", "Scoring and evaluation vs. official labels"],
  },
  {
    icon: "activity",
    tier: "Next.js",
    title: "Interactive dashboard",
    items: ["Live tactical dashboard + 3-D PCA view", "ROC, precision / recall, label overlay", "JSON / CSV export of every segment"],
  },
];

export function Architecture() {
  return (
    <section
      id="architecture"
      aria-labelledby="architecture-title"
      className="scroll-mt-20 border-y border-white/[0.06] bg-ink-950/60 py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          id="architecture-title"
          eyebrow="System architecture"
          title="Built for the edge, computed in Python"
          description="The interface is a Next.js application; all learning runs in Python serverless functions on Vercel, backed by a feature store extracted from the real UCSD Ped2 frames. Uploaded footage never leaves the device — only a compact grayscale frame stack is analysed."
        />

        <ol className="mt-14 grid items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr_auto_1fr]">
          {NODES.map((node, index) => (
            <Fragment key={node.title}>
              <Reveal as="li" delay={index * 90} className="surface flex flex-col gap-5 p-7">
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-signal-300">
                    <Icon name={node.icon} className="size-5" />
                  </span>
                  <div>
                    <p className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-fg-subtle">{node.tier}</p>
                    <h3 className="text-lg font-semibold tracking-tight">{node.title}</h3>
                  </div>
                </div>
                <ul className="flex flex-col gap-2.5 text-sm text-fg-muted">
                  {node.items.map((item) => (
                    <li key={item} className="flex gap-2.5">
                      <Icon name="check" className="mt-0.5 size-4 shrink-0 text-signal-400" />
                      {item}
                    </li>
                  ))}
                </ul>
              </Reveal>
              {index < NODES.length - 1 ? (
                <li aria-hidden="true" className="flex items-center justify-center py-1 text-fg-subtle lg:px-1">
                  <Icon name="arrowRight" className="size-5 rotate-90 lg:rotate-0" />
                </li>
              ) : null}
            </Fragment>
          ))}
        </ol>

        <div className="mt-8 flex items-start gap-3 rounded-2xl border border-good/20 bg-good/[0.06] p-5 text-sm text-fg-muted">
          <Icon name="lock" className="mt-0.5 size-5 shrink-0 text-good" />
          <p>
            <span className="font-medium text-fg">Privacy by design.</span> Video files are decoded in your browser.
            The analysis service receives only downsampled grayscale frames and stores nothing.
          </p>
        </div>
      </div>
    </section>
  );
}
