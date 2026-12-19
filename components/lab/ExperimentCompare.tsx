"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { runBenchmark } from "@/lib/api";
import { formatPercent } from "@/lib/format";
import type { AnalysisParams, BenchmarkResult } from "@/lib/types";

type SweepParameter = "zThreshold" | "varianceThreshold" | "minClusterSize";
type SweepRun = { value: number; result: BenchmarkResult };

const PARAMETER_META: Record<SweepParameter, { label: string; min: number; max: number; step: number; unit: string }> = {
  zThreshold: { label: "Outlier threshold", min: 1, max: 8, step: 0.1, unit: "z" },
  varianceThreshold: { label: "PCA variance target", min: 0.7, max: 0.99, step: 0.01, unit: "%" },
  minClusterSize: { label: "Minimum cluster size", min: 5, max: 100, step: 1, unit: "segments" },
};

function sweepValues(parameter: SweepParameter, params: AnalysisParams): number[] {
  const value = params[parameter];
  const { min, max } = PARAMETER_META[parameter];
  const delta = parameter === "zThreshold" ? 0.5 : parameter === "varianceThreshold" ? 0.05 : 10;
  const precision = parameter === "varianceThreshold" ? 2 : parameter === "zThreshold" ? 1 : 0;
  const candidates = [Math.max(min, value - delta), value, Math.min(max, value + delta)]
    .map((v) => Number(v.toFixed(precision)));
  if (new Set(candidates).size === candidates.length) return candidates;
  const start = Math.max(min, Math.min(value - delta, max - delta * 2));
  return [start, start + delta, start + delta * 2].map((v) => Number(v.toFixed(precision)));
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function exportComparisonCsv(runs: SweepRun[], parameter: SweepParameter) {
  const header = ["window", "stride", "variance_threshold", "min_cluster_size", "z_threshold", "frame_auc", "precision", "recall", "f1", "false_positive_rate", "components", "clusters"];
  const rows = runs.map(({ result }) => [
    result.params.window,
    result.params.stride,
    result.params.varianceThreshold,
    result.params.minClusterSize,
    result.params.zThreshold,
    result.frameAuc,
    result.precision,
    result.recall,
    result.f1,
    result.falsePositiveRate,
    result.components,
    result.clusters,
  ].map((item) => item ?? "").join(","));
  const blob = new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `pca-experiment-${parameter}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExperimentCompare({ params }: { params: AnalysisParams }) {
  const [parameter, setParameter] = useState<SweepParameter>("zThreshold");
  const [values, setValues] = useState(() => sweepValues("zThreshold", params));
  const [runs, setRuns] = useState<SweepRun[]>([]);
  const [status, setStatus] = useState<"idle" | "running" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  useEffect(() => {
    setValues(sweepValues(parameter, params));
    setRuns([]);
    setError(null);
  }, [parameter, params]);

  const selectParameter = (next: SweepParameter) => {
    setParameter(next);
    setValues(sweepValues(next, params));
    setRuns([]);
    setError(null);
    setStatus("idle");
  };

  const updateValue = (index: number, value: number) => {
    setValues((current) => current.map((existing, i) => i === index ? value : existing));
    setRuns([]);
    setError(null);
  };

  const meta = PARAMETER_META[parameter];
  const heldConstant = [
    parameter !== "zThreshold" ? `z ${params.zThreshold.toFixed(1)}` : null,
    parameter !== "varianceThreshold" ? `PCA ${Math.round(params.varianceThreshold * 100)}%` : null,
    parameter !== "minClusterSize" ? `cluster size ${params.minClusterSize}` : null,
    `window ${params.window} · stride ${params.stride}`,
  ].filter(Boolean).join(" · ");
  const validValues = values.length === 3 && values.every((value) => Number.isFinite(value) && value >= meta.min && value <= meta.max);
  const distinctValues = new Set(values).size === values.length;

  const compare = async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setRuns([]);
    setError(null);
    setStatus("running");
    try {
      for (const value of values) {
        const result = await runBenchmark({ ...params, [parameter]: value }, controller.signal);
        if (controller.signal.aborted) return;
        setRuns((current) => [...current, { value, result }]);
      }
      setStatus("idle");
    } catch (cause) {
      if (isAbort(cause)) {
        setStatus("idle");
        return;
      }
      setError(cause instanceof Error ? cause.message : "Experiment comparison failed.");
      setStatus("error");
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  };

  const cancel = () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setStatus("idle");
  };

  const bestF1 = runs.reduce<number | null>((best, run) => {
    const value = run.result.f1;
    return value !== null && (best === null || value > best) ? value : best;
  }, null);

  return (
    <div className="flex flex-col gap-6">
      <header className="max-w-3xl">
        <p className="eyebrow">Parameter experiments</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">Compare benchmark settings</h2>
        <p className="mt-2 text-sm leading-relaxed text-fg-muted">
          Sweep one parameter across three values. Each run evaluates all UCSD Ped2 test clips using the same training split, then compares the resulting detection metrics.
        </p>
      </header>

      <section className="surface flex flex-col gap-5 p-5 sm:p-6" aria-label="Experiment settings">
        <label className="flex max-w-md flex-col gap-2 text-sm text-fg">
          Parameter to compare
          <select
            value={parameter}
            disabled={status === "running"}
            onChange={(event) => selectParameter(event.target.value as SweepParameter)}
            className="rounded-lg border border-white/10 bg-ink-950 px-3 py-2 text-fg"
          >
            {(Object.keys(PARAMETER_META) as SweepParameter[]).map((key) => (
              <option key={key} value={key}>{PARAMETER_META[key].label}</option>
            ))}
          </select>
        </label>

        <div className="grid gap-4 sm:grid-cols-3">
          {values.map((value, index) => (
            <label key={`${parameter}-${index}`} className="flex flex-col gap-2 text-xs text-fg-muted">
              Run {index + 1} · {meta.unit}
              <input
                type="number"
                min={meta.min}
                max={meta.max}
                step={meta.step}
                value={value}
                disabled={status === "running"}
                onChange={(event) => updateValue(index, Number(event.target.value))}
                className="rounded-lg border border-white/10 bg-ink-950 px-3 py-2 font-mono text-sm text-fg"
              />
            </label>
          ))}
        </div>

        <p className="text-xs text-fg-subtle">Other settings held constant: {heldConstant}.</p>

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void compare()} disabled={status === "running" || !validValues || !distinctValues}>
            <Icon name="activity" className="size-4" />
            {status === "running" ? `Running ${runs.length + 1}/3…` : "Run 3-way comparison"}
          </Button>
          {status === "running" ? <Button variant="ghost" onClick={cancel}>Cancel</Button> : null}
          {!distinctValues ? <span className="text-xs text-caution">Choose three different values.</span> : null}
          {!validValues ? <span className="text-xs text-caution">Values must be within {meta.min}–{meta.max}.</span> : null}
        </div>
      </section>

      {error ? (
        <div role="alert" className="rounded-xl border border-anomaly/30 bg-anomaly/[0.08] p-3.5 text-sm text-fg">{error}</div>
      ) : null}

      {runs.length > 0 ? (
        <section className="surface overflow-hidden" aria-label="Comparison results" aria-busy={status === "running"}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3">
            <div>
              <h3 className="font-semibold text-fg">Benchmark comparison</h3>
              <p className="mt-1 text-xs text-fg-subtle">{runs.length} of 3 experiments complete · lower false-alarm rate is better.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {bestF1 !== null ? <span className="rounded-full border border-good/30 bg-good/10 px-3 py-1 font-mono text-xs text-good">Best F1 · {formatPercent(bestF1)}</span> : null}
              <Button size="sm" variant="secondary" onClick={() => exportComparisonCsv(runs, parameter)}>
                <Icon name="download" className="size-4" />
                Export CSV
              </Button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <caption className="sr-only">Metrics for each parameter setting in the experiment comparison</caption>
              <thead>
                <tr className="border-b border-white/[0.08] text-left text-xs text-fg-subtle">
                  <th scope="col" className="px-4 py-3 font-medium">Setting</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Frame AUC</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Precision</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Recall</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">F1</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">False alarms</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">PCA PCs</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Clusters</th>
                </tr>
              </thead>
              <tbody className="font-mono text-xs">
                {runs.map(({ value, result }, index) => (
                  <tr key={`${parameter}-${value}`} className="border-b border-white/[0.05] last:border-0">
                    <th scope="row" className="px-4 py-3 text-left font-medium text-fg">
                      Run {index + 1} · {parameter === "varianceThreshold" ? formatPercent(value, 1) : value}
                      {result.f1 !== null && result.f1 === bestF1 ? <span className="ml-2 rounded bg-good/10 px-1.5 py-0.5 text-[0.6rem] text-good">BEST F1</span> : null}
                    </th>
                    <td className="px-3 py-3 text-right text-fg-muted">{result.frameAuc === null ? "—" : result.frameAuc.toFixed(3)}</td>
                    <td className="px-3 py-3 text-right text-fg-muted">{result.precision === null ? "—" : formatPercent(result.precision)}</td>
                    <td className="px-3 py-3 text-right text-fg-muted">{result.recall === null ? "—" : formatPercent(result.recall)}</td>
                    <td className="px-3 py-3 text-right text-fg">{result.f1 === null ? "—" : formatPercent(result.f1)}</td>
                    <td className="px-3 py-3 text-right text-fg-muted">{result.falsePositiveRate === null ? "—" : formatPercent(result.falsePositiveRate)}</td>
                    <td className="px-3 py-3 text-right text-fg-muted">{result.components}</td>
                    <td className="px-4 py-3 text-right text-fg-muted">{result.clusters}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {status === "running" ? <p className="px-4 py-3 text-xs text-fg-subtle" role="status">The remaining benchmark runs are still processing.</p> : null}
        </section>
      ) : null}

      {runs.length === 0 && status !== "running" ? (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-6 text-sm text-fg-muted">
          Choose a parameter and run the comparison to see how its settings change detection performance across the full benchmark.
        </div>
      ) : null}
    </div>
  );
}
