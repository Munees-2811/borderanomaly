"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useAnalysis } from "@/hooks/useAnalysis";

import { BenchmarkPanel } from "./BenchmarkPanel";
import { DatasetClipPicker } from "./DatasetClipPicker";
import { ExperimentCompare } from "./ExperimentCompare";
import { EmptyState } from "./EmptyState";
import { LabTabs, type LabTab } from "./LabTabs";
import { ParameterPanel } from "./ParameterPanel";
import { ResultsDashboard } from "./results/ResultsDashboard";
import { RunStatus } from "./RunStatus";
import { SourcePicker } from "./SourcePicker";
import { UploadControls } from "./UploadControls";

type View = "clip" | "benchmark" | "compare";

const TABS: readonly LabTab<View>[] = [
  { id: "clip", label: "Clip analysis" },
  { id: "benchmark", label: "Dataset benchmark" },
  { id: "compare", label: "Compare runs" },
];

export function LabWorkspace() {
  const {
    state,
    busy,
    setSource,
    setClip,
    setParams,
    resetParams,
    setSamplingRate,
    selectVideo,
    run,
    cancel,
    evaluateBenchmark,
  } = useAnalysis();
  const [view, setView] = useState<View>("clip");
  const [pendingRun, setPendingRun] = useState(false);
  const resultsRef = useRef<HTMLElement>(null);

  const canRun = !busy && (state.source === "dataset" || state.videos.monitor !== null);
  const runLabel = state.result ? "Re-run analysis" : "Run analysis";

  // On stacked (mobile) layouts the results sit below the controls — bring them into view after each run.
  useEffect(() => {
    if (state.runId === 0 || window.matchMedia("(min-width: 1024px)").matches) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultsRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [state.runId]);

  // "Analyse" from the benchmark table selects the clip, then runs once state has updated.
  useEffect(() => {
    if (!pendingRun) return;
    setPendingRun(false);
    void run();
  }, [pendingRun, run]);

  const openClip = (clipId: string) => {
    setSource("dataset");
    setClip(clipId);
    setView("clip");
    setPendingRun(true);
  };

  const showTabs = state.source === "dataset";
  const activeView: View = showTabs ? view : "clip";

  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start xl:gap-8">
      <aside
        aria-label="Analysis controls"
        className="surface flex flex-col gap-8 p-5 sm:p-6 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto"
      >
        <SourcePicker value={state.source} disabled={busy} onChange={setSource} />

        {state.source === "dataset" ? (
          <DatasetClipPicker value={state.clipId} disabled={busy} onChange={setClip} />
        ) : (
          <UploadControls
            videos={state.videos}
            samplingRate={state.samplingRate}
            disabled={busy}
            onFile={(role, file) => void selectVideo(role, file)}
            onSamplingRate={setSamplingRate}
          />
        )}

        <div className="flex flex-col gap-3">
          <Button
            size="lg"
            onClick={() => {
              setView("clip");
              void run();
            }}
            disabled={!canRun}
            className="w-full"
          >
            <Icon name="activity" className="size-4" />
            {busy ? "Analysing…" : runLabel}
          </Button>
          {busy ? (
            <Button size="sm" variant="ghost" onClick={cancel} className="w-full">
              Cancel
            </Button>
          ) : null}
          <RunStatus status={state.status} progress={state.progress} error={state.error} />
        </div>

        <details className="group border-t border-white/[0.07] pt-6" open>
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-fg marker:hidden">
            <span className="flex items-center gap-2">
              <Icon name="sliders" className="size-4 text-fg-muted" />
              Pipeline parameters
            </span>
            <Icon name="arrowDown" className="size-4 text-fg-subtle transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-6">
            <ParameterPanel
              params={state.params}
              disabled={busy}
              fixedSegmentation={state.source === "dataset"}
              onChange={setParams}
              onReset={resetParams}
            />
          </div>
        </details>
      </aside>

      <section ref={resultsRef} aria-label="Analysis results" className="flex min-w-0 scroll-mt-20 flex-col gap-6">
        {showTabs ? <LabTabs tabs={TABS} value={activeView} onChange={setView} idPrefix="lab" /> : null}

        <div
          id={`lab-panel-${activeView}`}
          role={showTabs ? "tabpanel" : undefined}
          aria-labelledby={showTabs ? `lab-tab-${activeView}` : undefined}
        >
          {activeView === "benchmark" ? (
            <BenchmarkPanel
              result={state.benchmark.result}
              live={state.benchmark.live}
              running={state.benchmark.status === "running"}
              error={state.benchmark.error}
              onRun={() => void evaluateBenchmark()}
              onOpenClip={openClip}
            />
          ) : activeView === "compare" ? (
            <ExperimentCompare params={state.params} />
          ) : state.result && state.playback ? (
            <div className={busy ? "pointer-events-none opacity-60 transition-opacity" : "transition-opacity"} aria-busy={busy}>
              <ResultsDashboard key={state.runId} result={state.result} playback={state.playback} />
            </div>
          ) : (
            <EmptyState busy={busy} source={state.source} />
          )}
        </div>
      </section>
    </div>
  );
}
