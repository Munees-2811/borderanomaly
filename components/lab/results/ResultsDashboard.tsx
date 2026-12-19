"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import { ChartCard } from "@/components/charts/ChartCard";
import { LoadingsTable } from "@/components/charts/LoadingsTable";
import { PcaScatter } from "@/components/charts/PcaScatter";
import { VarianceChart } from "@/components/charts/VarianceChart";
import type { PlaybackSource } from "@/hooks/useAnalysis";
import { PED2_CATALOG, clipLabel } from "@/lib/dataset";
import { formatPercent } from "@/lib/format";
import type { AnalysisResult, SegmentResult } from "@/lib/types";

import { ActivityTimeline } from "../ActivityTimeline";
import type { PlayerHandle } from "../player/types";
import { VideoFeedPlayer, type GroundTruthSource } from "../player/VideoFeedPlayer";
import { ClusterTable } from "./ClusterTable";
import { EventList } from "./EventList";
import { ExportActions } from "./ExportActions";
import { KpiStrip } from "./KpiStrip";
import { MetricTiles } from "./MetricTiles";
import { SegmentTable } from "./SegmentTable";

interface ResultsDashboardProps {
  result: AnalysisResult;
  playback: PlaybackSource;
}

/** Resolve the playhead's segment: overlapping windows are tie-broken by highest z-score. */
function resolvePlayhead(segments: SegmentResult[], time: number) {
  let active: SegmentResult | null = null;
  let anomalous = false;
  for (const segment of segments) {
    if (time < segment.startSec || time >= segment.endSec) continue;
    if (segment.anomalous) anomalous = true;
    if (!active || segment.zscore > active.zscore) active = segment;
  }
  return { active, anomalous };
}

const BASELINE_DESCRIPTION: Record<AnalysisResult["baselineSource"], string> = {
  "ped2-train": "Routine model (PCA + HDBSCAN) learned from the 16 normal-only UCSD Ped2 training videos.",
  reference: "Routine model learned from your reference footage.",
  self: "No reference footage: HDBSCAN clustered this clip itself.",
};

export function ResultsDashboard({ result, playback }: ResultsDashboardProps) {
  const playerRef = useRef<PlayerHandle>(null);
  const [time, setTime] = useState(0);
  const duration = result.meta.durationSec;

  const { active, anomalous } = useMemo(() => resolvePlayhead(result.segments, time), [result.segments, time]);
  const seek = useCallback((seconds: number) => playerRef.current?.seek(seconds), []);
  const selectSegment = useCallback((segment: SegmentResult) => playerRef.current?.seek(segment.startSec), []);

  const groundTruth: GroundTruthSource | undefined =
    playback.kind === "dataset"
      ? { fps: playback.clip.fps, ranges: playback.clip.truthRanges, boxesUrl: playback.clip.boxes }
      : undefined;

  const title = playback.kind === "dataset" ? `UCSD Ped2 · ${clipLabel(playback.clip.id)}` : "Your camera footage";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Clip analysis</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-1 text-sm text-fg-muted">
            {result.meta.segmentCount} segments of {result.meta.windowFrames} frames (stride {result.meta.strideFrames}) over{" "}
            {duration.toFixed(1)} s. {BASELINE_DESCRIPTION[result.baselineSource]}
            {playback.kind === "video" && playback.sourceSeconds > playback.analyzedSeconds + 0.5
              ? ` First ${playback.analyzedSeconds.toFixed(0)} s of ${playback.sourceSeconds.toFixed(0)} s analysed.`
              : ""}
          </p>
        </div>
        <ExportActions result={result} />
      </div>

      <KpiStrip result={result} />

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <ChartCard
          id="feed-title"
          title="Footage & alert timeline"
          description="Bars show each segment's outlier score against the HDBSCAN routine clusters; red bars are outliers (−1). Drag the timeline or click any chart to seek."
        >
          <div className="flex flex-col gap-5">
            <VideoFeedPlayer
              ref={playerRef}
              url={playback.kind === "dataset" ? playback.clip.video : playback.url}
              cameraLabel={playback.kind === "dataset" ? `UCSD Ped2 · ${playback.clip.id}` : "Uploaded footage"}
              aspect={playback.kind === "dataset" ? PED2_CATALOG.nativeWidth / PED2_CATALOG.nativeHeight : 16 / 9}
              duration={duration}
              modelAnomalous={anomalous}
              cluster={active?.cluster ?? null}
              groundTruth={groundTruth}
              onTime={setTime}
            />
            <ActivityTimeline
              segments={result.segments}
              events={result.events}
              truthRanges={result.evaluation?.truthRanges}
              fps={result.meta.fps}
              duration={duration}
              time={time}
              zThreshold={result.params.zThreshold}
              onSeek={seek}
            />
          </div>
        </ChartCard>

        <ChartCard id="events-title" title="Alert events" description="Consecutive alerted segments merged into events. Select one to review it.">
          <EventList events={result.events} activeTime={time} onSeek={seek} />
        </ChartCard>
      </div>

      {result.evaluation ? (
        <ChartCard
          id="evaluation-title"
          title="Evaluation against official labels"
          description="Frame-level comparison of this clip's alerts with the dataset's manually annotated ground truth."
        >
          <MetricTiles metrics={result.evaluation} compact />
        </ChartCard>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          id="scatter-title"
          title="Reduced representation"
          description="Routine footage (grey) and each monitored segment projected onto the leading principal components."
        >
          <PcaScatter
            segments={result.segments}
            baselinePoints={result.baselinePoints}
            explainedRatio={result.pca.explainedRatio}
            activeIndex={active?.index ?? null}
            onSelect={selectSegment}
          />
        </ChartCard>

        <ChartCard
          id="variance-title"
          title="PCA variance spectrum"
          description={`${result.pca.components} of ${result.pca.inputDim} components retain ${formatPercent(result.pca.retainedVariance)} of routine-footage variance.`}
          footer={
            result.pca.anomalyRelevantRetention !== null
              ? `Anomaly-relevant variance: ${formatPercent(result.pca.anomalyRelevantRetention)} of the alerted segments' deviation from routine behaviour lies inside the retained subspace.`
              : undefined
          }
        >
          <VarianceChart
            explainedRatio={result.pca.explainedRatio}
            cumulative={result.pca.cumulative}
            components={result.pca.components}
            threshold={result.params.varianceThreshold}
          />
        </ChartCard>
      </div>

      <div className="grid gap-6 2xl:grid-cols-[1.2fr_1fr]">
        <ChartCard
          id="clusters-title"
          title="HDBSCAN clusters"
          description={
            result.baselineSource === "self"
              ? "Density clusters of this clip: dense regions are routine behaviour; sparse points (−1) are anomalous."
              : "Dense clusters of routine behaviour learned from normal footage. Monitored segments outside every cluster are labelled −1."
          }
          footer={`Outlier score: distance to the ${result.clustering.neighbors}th-nearest clustered routine segment, robust z-scored on held-out routine footage (median ${result.clustering.distanceMedian.toFixed(2)}, scale ${result.clustering.distanceScale.toFixed(2)}).`}
        >
          <ClusterTable
            clusters={result.clustering.clusters}
            outlierSegments={result.clustering.outlierSegments}
            baselineNoise={result.clustering.baselineNoise}
            baselineSource={result.baselineSource}
          />
        </ChartCard>

        <ChartCard id="loadings-title" title="What drives the components" description="Share of each component's squared loadings by feature family.">
          <LoadingsTable loadings={result.pca.loadings} families={result.features.families} explainedRatio={result.pca.explainedRatio} />
        </ChartCard>
      </div>

      <SegmentTable segments={result.segments} activeIndex={active?.index ?? null} onSeek={seek} />
    </div>
  );
}
