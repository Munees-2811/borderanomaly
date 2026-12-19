"""Frame-level evaluation metrics (implemented in NumPy, no scikit-learn dependency)."""

from __future__ import annotations

from typing import Any

import numpy as np

from .features import Segment


def frame_scores(segments: list[Segment], segment_scores: np.ndarray, frame_count: int) -> np.ndarray:
    """Spread segment scores onto frames: each frame takes the maximum score of the windows covering it.

    Frames not covered by any window (a short tail when the clip length is not a multiple of the
    stride) inherit the score of the last window.
    """
    scores = np.full(frame_count, -np.inf, dtype=np.float64)
    for seg in segments:
        span = slice(seg.start, seg.end + 1)
        scores[span] = np.maximum(scores[span], segment_scores[seg.index])
    if np.isneginf(scores).any():
        last = segments[-1]
        scores[np.isneginf(scores)] = segment_scores[last.index]
    return scores


def _average_ranks(values: np.ndarray) -> np.ndarray:
    order = np.argsort(values, kind="mergesort")
    sorted_values = values[order]
    ranks = np.empty(len(values), dtype=np.float64)
    i = 0
    while i < len(values):
        j = i
        while j + 1 < len(values) and sorted_values[j + 1] == sorted_values[i]:
            j += 1
        ranks[order[i : j + 1]] = (i + j) / 2.0 + 1.0
        i = j + 1
    return ranks


def roc_auc(labels: np.ndarray, scores: np.ndarray) -> float | None:
    """Area under the ROC curve via the Mann–Whitney U statistic (ties averaged)."""
    labels = labels.astype(bool)
    positives = int(labels.sum())
    negatives = int((~labels).sum())
    if positives == 0 or negatives == 0:
        return None
    ranks = _average_ranks(scores.astype(np.float64))
    u = ranks[labels].sum() - positives * (positives + 1) / 2.0
    return float(u / (positives * negatives))


def roc_curve(labels: np.ndarray, scores: np.ndarray, max_points: int = 120) -> list[dict[str, float]]:
    """ROC curve points (FPR, TPR, threshold), downsampled for transport."""
    labels = labels.astype(bool)
    positives = max(int(labels.sum()), 1)
    negatives = max(int((~labels).sum()), 1)
    order = np.argsort(-scores, kind="mergesort")
    sorted_scores = scores[order]
    sorted_labels = labels[order]
    tps = np.cumsum(sorted_labels)
    fps = np.cumsum(~sorted_labels)
    distinct = np.r_[np.nonzero(np.diff(sorted_scores))[0], len(sorted_scores) - 1]
    tpr = np.r_[0.0, tps[distinct] / positives]
    fpr = np.r_[0.0, fps[distinct] / negatives]
    thresholds = np.r_[np.inf, sorted_scores[distinct]]
    if len(tpr) > max_points:
        keep = np.unique(np.r_[0, np.linspace(0, len(tpr) - 1, max_points).astype(int), len(tpr) - 1])
        tpr, fpr, thresholds = tpr[keep], fpr[keep], thresholds[keep]
    return [
        {"fpr": float(f), "tpr": float(t), "threshold": float(th) if np.isfinite(th) else None}
        for f, t, th in zip(fpr, tpr, thresholds)
    ]


def binary_metrics(labels: np.ndarray, predicted: np.ndarray) -> dict[str, Any]:
    labels = labels.astype(bool)
    predicted = predicted.astype(bool)
    tp = int((labels & predicted).sum())
    fp = int((~labels & predicted).sum())
    fn = int((labels & ~predicted).sum())
    tn = int((~labels & ~predicted).sum())
    precision = tp / (tp + fp) if tp + fp else None
    recall = tp / (tp + fn) if tp + fn else None
    f1 = 2 * precision * recall / (precision + recall) if precision and recall else (0.0 if precision is not None and recall is not None else None)
    total = tp + fp + fn + tn
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "accuracy": (tp + tn) / total if total else None,
        "falsePositiveRate": fp / (fp + tn) if fp + tn else None,
    }


def ranges(mask: np.ndarray) -> list[list[int]]:
    """Run-length encode a boolean frame mask as inclusive [start, end] frame index pairs."""
    out: list[list[int]] = []
    start: int | None = None
    for i, value in enumerate(mask.astype(bool)):
        if value and start is None:
            start = i
        elif not value and start is not None:
            out.append([start, i - 1])
            start = None
    if start is not None:
        out.append([start, len(mask) - 1])
    return out
