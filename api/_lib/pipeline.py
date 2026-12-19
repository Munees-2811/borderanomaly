"""End-to-end analysis: features → PCA → HDBSCAN → routine/anomaly separation → evaluation.

Baseline mode — the routine model (PCA + HDBSCAN) is learned from footage of routine
activity from the same camera: the UCSD Ped2 normal-only training clips, or a reference clip
uploaded by the user. Monitored segments outside every routine cluster are labelled -1.

Self mode — without reference footage, HDBSCAN clusters the monitored clip itself; its
sparse points (-1) and segments far from the dense clusters are anomalous.

Labels are never used for learning; ground truth is only used for evaluation.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Literal

import numpy as np

from . import dataset, features, metrics, pca, routine

BaselineSource = Literal["ped2-train", "reference", "self"]

MIN_SEGMENTS = 8
SCATTER_DIMS = 3
MAX_BASELINE_POINTS = 600
DEFAULT_Z_THRESHOLD = 3.0


@dataclass(frozen=True)
class Params:
    window: int = 8
    stride: int = 2
    variance_threshold: float = 0.90
    min_cluster_size: int = 25
    z_threshold: float = DEFAULT_Z_THRESHOLD

    @staticmethod
    def from_payload(raw: dict[str, Any] | None) -> "Params":
        raw = raw or {}

        def num(key: str, default: float, lo: float, hi: float) -> float:
            value = raw.get(key, default)
            if not isinstance(value, (int, float)) or isinstance(value, bool) or not np.isfinite(value):
                raise ValueError(f"Parameter '{key}' must be a number.")
            if not lo <= value <= hi:
                raise ValueError(f"Parameter '{key}' must be between {lo} and {hi}.")
            return float(value)

        return Params(
            window=int(num("window", 8, 4, 16)),
            stride=int(num("stride", 2, 1, 8)),
            variance_threshold=num("varianceThreshold", 0.90, 0.7, 0.99),
            min_cluster_size=int(num("minClusterSize", 25, 5, 100)),
            z_threshold=num("zThreshold", DEFAULT_Z_THRESHOLD, 1.0, 8.0),
        )

    def to_payload(self) -> dict[str, Any]:
        return {
            "window": self.window,
            "stride": self.stride,
            "varianceThreshold": self.variance_threshold,
            "minClusterSize": self.min_cluster_size,
            "zThreshold": self.z_threshold,
        }


@lru_cache(maxsize=16)
def ped2_routine_model(variance_threshold: float, min_cluster_size: int) -> routine.RoutineModel:
    """Routine model from the UCSD Ped2 normal-only training clips; cached per warm instance."""
    store = dataset.load_store()
    return routine.fit_routine_model(store.train_features, store.train_groups, variance_threshold, min_cluster_size)


# ---------------------------------------------------------------------------
# Payload helpers
# ---------------------------------------------------------------------------


def _merge_events(segments: list[features.Segment], flags: np.ndarray, z: np.ndarray, fps: float) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    for seg in segments:
        if not flags[seg.index]:
            continue
        start_sec, end_sec = seg.start / fps, (seg.end + 1) / fps
        if current is not None and start_sec <= current["endSec"]:
            current["endSec"] = end_sec
            current["segments"].append(seg.index)
            current["peakScore"] = max(current["peakScore"], float(z[seg.index]))
        else:
            current = {"id": len(events) + 1, "startSec": start_sec, "endSec": end_sec, "segments": [seg.index], "peakScore": float(z[seg.index])}
            events.append(current)
    return events


def _pca_payload(model: pca.PCAModel, retention: float | None) -> dict[str, Any]:
    visible = min(len(model.explained_ratio), max(20, model.components + 8), 120)
    loadings = pca.family_loadings(model, features.family_index(), len(features.FAMILIES))
    return {
        "inputDim": features.FEATURE_DIM,
        "components": model.components,
        "explainedRatio": [float(v) for v in model.explained_ratio[:visible]],
        "cumulative": [float(v) for v in model.cumulative[:visible]],
        "retainedVariance": model.retained_variance,
        "anomalyRelevantRetention": retention,
        "compressionRatio": features.FEATURE_DIM / model.components,
        "loadings": [
            {"component": i + 1, "families": [{"key": features.FAMILIES[f].key, "share": s} for f, s in enumerate(row)]}
            for i, row in enumerate(loadings)
        ],
    }


def _sample_indices(count: int, limit: int) -> np.ndarray:
    return np.arange(count) if count <= limit else np.linspace(0, count - 1, limit).astype(int)


def _clustering_payload(model: routine.RoutineModel, scored: routine.Scored, flags: np.ndarray) -> dict[str, Any]:
    sizes = np.bincount(model.clustered_labels, minlength=model.n_clusters)
    clusters = [
        {
            "id": j,
            "size": int(sizes[j]),
            "share": float(sizes[j] / model.baseline_count),
            "monitoredSize": int(((scored.labels == j)).sum()),
            "nearestFlagged": int(((scored.nearest == j) & flags).sum()),
        }
        for j in range(model.n_clusters)
    ]
    return {
        "method": "HDBSCAN",
        "clusters": clusters,
        "clusterCount": model.n_clusters,
        "minClusterSize": model.min_cluster_size,
        "minSamples": routine.MIN_SAMPLES,
        "neighbors": model.k,
        "baselineSegments": model.baseline_count,
        "baselineNoise": int((model.baseline_labels == -1).sum()),
        "outlierSegments": int(flags.sum()),
        "distanceMedian": model.scale.median,
        "distanceScale": model.scale.scale,
    }


def _segments_payload(segments: list[features.Segment], fps: float, scored: routine.Scored, flags: np.ndarray) -> list[dict[str, Any]]:
    return [
        {
            "index": seg.index,
            "startFrame": seg.start,
            "endFrame": seg.end,
            "startSec": seg.start / fps,
            "endSec": (seg.end + 1) / fps,
            "cluster": -1 if flags[seg.index] else int(scored.nearest[seg.index]),
            "nearestCluster": int(scored.nearest[seg.index]),
            "pc": [float(v) for v in scored.scores[seg.index, :SCATTER_DIMS]],
            "distance": float(scored.distance[seg.index]),
            "zscore": float(scored.z[seg.index]),
            "anomalous": bool(flags[seg.index]),
            "reconstructionError": float(scored.reconstruction_error[seg.index]),
        }
        for seg in segments
    ]


def _evaluation(segments: list[features.Segment], z: np.ndarray, truth: np.ndarray, threshold: float) -> dict[str, Any]:
    frame_z = metrics.frame_scores(segments, z, len(truth))
    predicted = frame_z > threshold
    return {
        "frameAuc": metrics.roc_auc(truth, frame_z),
        **metrics.binary_metrics(truth, predicted),
        "truthRanges": metrics.ranges(truth),
        "predictedRanges": metrics.ranges(predicted),
        "anomalousFrames": int(truth.sum()),
    }


def _analysis(
    model: routine.RoutineModel,
    baseline: np.ndarray,
    monitored: np.ndarray,
    segments: list[features.Segment],
    fps: float,
    params: Params,
    source: BaselineSource,
    truth: np.ndarray | None = None,
    extra_flags: np.ndarray | None = None,
) -> dict[str, Any]:
    scored = routine.score(model, monitored, params.z_threshold)
    flags = scored.labels == -1
    if extra_flags is not None:
        flags = flags | extra_flags
    retention = pca.anomaly_variance_retention(model.pca, baseline, monitored[flags])
    sample = _sample_indices(model.baseline_count, MAX_BASELINE_POINTS)
    result: dict[str, Any] = {
        "baselineSource": source,
        "pca": _pca_payload(model.pca, retention),
        "clustering": _clustering_payload(model, scored, flags),
        "segments": _segments_payload(segments, fps, scored, flags),
        "baselinePoints": [[float(v) for v in model.baseline_scores[i, :SCATTER_DIMS]] for i in sample],
        "baselineLabels": [int(model.baseline_labels[i]) for i in sample],
        "events": _merge_events(segments, flags, scored.z, fps),
    }
    if truth is not None:
        result["evaluation"] = _evaluation(segments, scored.z, truth, params.z_threshold)
    return result


def _meta(source: str, fps: float, frame_count: int, width: int, height: int, params: Params, segments: int) -> dict[str, Any]:
    return {
        "source": source,
        "fps": fps,
        "frameCount": int(frame_count),
        "width": int(width),
        "height": int(height),
        "durationSec": frame_count / fps,
        "windowFrames": params.window,
        "strideFrames": params.stride,
        "segmentCount": segments,
        "processingMs": 0.0,
    }


def _features_payload() -> dict[str, Any]:
    return {"dimension": features.FEATURE_DIM, "families": [{"key": f.key, "label": f.label, "dims": f.dims} for f in features.FAMILIES]}


# ---------------------------------------------------------------------------
# Entry points
# ---------------------------------------------------------------------------


def run_dataset_clip(clip_id: str, params: Params) -> dict[str, Any]:
    started = time.perf_counter()
    store = dataset.load_store()
    clip = store.clip(clip_id)
    params = Params(**{**params.__dict__, "window": store.window, "stride": store.stride})
    model = ped2_routine_model(params.variance_threshold, params.min_cluster_size)
    body = _analysis(model, store.train_features, clip.features, clip.segments, store.fps, params, "ped2-train", clip.labels)
    result = {
        "meta": {**_meta("dataset", store.fps, clip.frame_count, store.width, store.height, params, len(clip.segments)), "clipId": clip.clip_id},
        "params": params.to_payload(),
        "features": _features_payload(),
        **body,
    }
    result["meta"]["processingMs"] = (time.perf_counter() - started) * 1000.0
    return result


def run_upload(monitored_frames: np.ndarray, reference_frames: np.ndarray | None, fps: float, params: Params) -> dict[str, Any]:
    started = time.perf_counter()
    frame_count, height, width = monitored_frames.shape
    segments = features.make_segments(frame_count, params.window, params.stride)
    if len(segments) < MIN_SEGMENTS:
        raise ValueError(
            f"Only {len(segments)} segments could be formed from the monitored clip; at least {MIN_SEGMENTS} are "
            "required. Use a longer clip, a higher sampling rate or a smaller window/stride."
        )
    monitored, _ = features.extract_features(monitored_frames, segments)

    if reference_frames is not None:
        ref_segments = features.make_segments(len(reference_frames), params.window, params.stride)
        if len(ref_segments) < MIN_SEGMENTS:
            raise ValueError("The reference clip is too short to learn routine activity. Provide a longer clip.")
        baseline, _ = features.extract_features(reference_frames, ref_segments)
        model = routine.fit_routine_model(
            baseline, routine.contiguous_groups(len(baseline)), params.variance_threshold, params.min_cluster_size
        )
        body = _analysis(model, baseline, monitored, segments, fps, params, "reference")
    else:
        min_size = max(5, min(params.min_cluster_size, len(monitored) // 4))
        model = routine.fit_routine_model(monitored, routine.contiguous_groups(len(monitored)), params.variance_threshold, min_size)
        body = _analysis(model, monitored, monitored, segments, fps, params, "self", extra_flags=model.baseline_labels == -1)

    result = {"meta": _meta("upload", fps, frame_count, width, height, params, len(segments)), "params": params.to_payload(), "features": _features_payload(), **body}
    result["meta"]["processingMs"] = (time.perf_counter() - started) * 1000.0
    return result


def run_benchmark(params: Params) -> dict[str, Any]:
    """Evaluate the routine model on all UCSD Ped2 test clips against the official frame-level labels."""
    started = time.perf_counter()
    store = dataset.load_store()
    model = ped2_routine_model(params.variance_threshold, params.min_cluster_size)

    truths, frame_scores, rows = [], [], []
    for clip in store.clips.values():
        scored = routine.score(model, clip.features, params.z_threshold)
        frame_z = metrics.frame_scores(clip.segments, scored.z, clip.frame_count)
        truths.append(clip.labels)
        frame_scores.append(frame_z)
        rows.append(
            {
                "clipId": clip.clip_id,
                "frames": clip.frame_count,
                "anomalousFrames": int(clip.labels.sum()),
                "frameAuc": metrics.roc_auc(clip.labels, frame_z),
                **metrics.binary_metrics(clip.labels, frame_z > params.z_threshold),
            }
        )

    truth = np.concatenate(truths)
    scores = np.concatenate(frame_scores)
    return {
        "dataset": "UCSD Ped2",
        "method": "PCA + HDBSCAN",
        "params": {**params.to_payload(), "window": store.window, "stride": store.stride},
        "components": model.pca.components,
        "retainedVariance": model.pca.retained_variance,
        "clusters": model.n_clusters,
        "baselineNoise": int((model.baseline_labels == -1).sum()),
        "trainClips": store.train_clip_count,
        "trainFrames": store.train_frame_count,
        "trainSegments": model.baseline_count,
        "testClips": len(rows),
        "testFrames": int(len(truth)),
        "anomalousFrames": int(truth.sum()),
        "frameAuc": metrics.roc_auc(truth, scores),
        **metrics.binary_metrics(truth, scores > params.z_threshold),
        "roc": metrics.roc_curve(truth, scores),
        "clips": rows,
        "processingMs": (time.perf_counter() - started) * 1000.0,
    }
