import { Icon, type IconName } from "@/components/ui/Icon";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { OBJECTIVES } from "@/lib/site";

const ICONS: readonly IconName[] = ["film", "layers", "scatter"];

export function Objectives() {
  return (
    <section id="objectives" aria-labelledby="objectives-title" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          id="objectives-title"
          eyebrow="Project objectives"
          title="Three stages, one unsupervised pipeline"
          description="Each stage feeds the next: rich descriptors capture what happens on camera, PCA distils them, and clustering reveals what does not fit routine behaviour."
        />

        <ol className="mt-14 grid gap-5 md:grid-cols-3">
          {OBJECTIVES.map((objective, index) => (
            <Reveal as="li" key={objective.step} delay={index * 90} className="group relative">
              <article className="surface relative flex h-full flex-col gap-5 overflow-hidden p-7 transition-colors duration-300 group-hover:border-signal-400/30">
                <div className="absolute -right-12 -top-12 size-40 rounded-full bg-[radial-gradient(closest-side,rgb(34_200_229/0.12),transparent)] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
                <div className="flex items-center justify-between">
                  <span className="flex size-12 items-center justify-center rounded-xl border border-signal-400/25 bg-signal-400/[0.08] text-signal-300">
                    <Icon name={ICONS[index] ?? "activity"} className="size-6" />
                  </span>
                  <span className="font-mono text-sm text-fg-subtle">Stage {objective.step}</span>
                </div>
                <h3 className="text-xl font-semibold tracking-tight">{objective.title}</h3>
                <p className="text-pretty leading-relaxed text-fg-muted">{objective.text}</p>
              </article>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
