"""Routine-activity model: PCA subspace + HDBSCAN density clusters + calibrated outlier scoring.

Fitting (on footage of routine activity only):
  1. PCA on z-scored features, keeping the fewest components that reach the variance target.
  2. HDBSCAN on the PCA scores → dense clusters of routine behaviour; sparse points get -1.
  3. Outlier score of a segment = distance to its k-th nearest clustered routine point.
  4. Calibration: those distances are measured for every routine segment against routine
     footage from *other* recording groups (leave-one-group-out), so the threshold reflects
     unseen normal footage rather than memorised training points. The robust z-score uses
     the median and MAD of these held-out distances.

Scoring (new footage): project → k-NN distance → robust z. A segment whose z exceeds the
threshold lies outside every routine cluster and is labelled -1 (anomalous); otherwise it
takes the label of its nearest routine cluster (approximate HDBSCAN prediction).
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from . import pca
from .cluster import RobustScale, robust_scale
from .hdbscan import hdbscan

K_NEIGHBORS = 5
MIN_SAMPLES = 5


@dataclass(frozen=True)
class RoutineModel:
    pca: pca.PCAModel
    baseline_scores: np.ndarray  # (n, k) PCA scores of routine footage
    baseline_labels: np.ndarray  # (n,) HDBSCAN labels, -1 = sparse routine point
    clustered_scores: np.ndarray  # routine points inside HDBSCAN clusters
    clustered_labels: np.ndarray
    n_clusters: int
    min_cluster_size: int
    scale: RobustScale
    k: int

    @property
    def baseline_count(self) -> int:
        return len(self.baseline_scores)


@dataclass(frozen=True)
class Scored:
    scores: np.ndarray  # (m, k) PCA scores
    distance: np.ndarray  # k-NN distance to routine clusters
    z: np.ndarray  # robust z-score
    nearest: np.ndarray  # nearest routine cluster id
    labels: np.ndarray  # nearest cluster id, or -1 when z > threshold
    reconstruction_error: np.ndarray


def _kth_distance(queries: np.ndarray, reference: np.ndarray, k: int) -> tuple[np.ndarray, np.ndarray]:
    """Distance to the k-th nearest reference point and the index of the nearest one."""
    d2 = np.maximum(
        (queries * queries).sum(1)[:, None] + (reference * reference).sum(1)[None, :] - 2.0 * (queries @ reference.T),
        0.0,
    )
    k = min(k, len(reference))
    kth = np.partition(d2, k - 1, axis=1)[:, k - 1]
    return np.sqrt(kth), d2.argmin(axis=1)


def fit_routine_model(
    baseline: np.ndarray,
    groups: np.ndarray,
    variance_threshold: float,
    min_cluster_size: int,
    k: int = K_NEIGHBORS,
) -> RoutineModel:
    model_pca = pca.fit_pca(baseline, variance_threshold)
    scores = model_pca.transform(baseline)

    result = hdbscan(scores, min_cluster_size=min(min_cluster_size, max(len(scores) // 2, 2)), min_samples=MIN_SAMPLES)
    labels = result.labels
    if result.n_clusters == 0:  # degenerate footage: treat all routine points as one cluster
        labels = np.zeros(len(scores), dtype=np.int64)
    clustered = labels >= 0

    held_out = np.empty(len(scores))
    unique_groups = np.unique(groups)
    if len(unique_groups) > 1:
        for g in unique_groups:
            mask = groups == g
            reference = scores[clustered & ~mask]
            if len(reference) < k:
                reference = scores[~mask]
            held_out[mask], _ = _kth_distance(scores[mask], reference, k)
    else:  # single group: leave-one-out (skip the point itself)
        d, _ = _kth_distance(scores, scores[clustered], k + 1)
        held_out[:] = d

    return RoutineModel(
        pca=model_pca,
        baseline_scores=scores,
        baseline_labels=labels,
        clustered_scores=scores[clustered],
        clustered_labels=labels[clustered],
        n_clusters=int(labels.max() + 1),
        min_cluster_size=min_cluster_size,
        scale=robust_scale(held_out),
        k=k,
    )


def score(model: RoutineModel, features: np.ndarray, z_threshold: float) -> Scored:
    scores = model.pca.transform(features)
    distance, nearest_index = _kth_distance(scores, model.clustered_scores, model.k)
    z = model.scale.z(distance)
    nearest = model.clustered_labels[nearest_index]
    labels = np.where(z > z_threshold, -1, nearest)
    return Scored(
        scores=scores,
        distance=distance,
        z=z,
        nearest=nearest,
        labels=labels,
        reconstruction_error=model.pca.reconstruction_error(features),
    )


def contiguous_groups(count: int, parts: int = 4) -> np.ndarray:
    """Split a single recording into contiguous blocks for leave-one-block-out calibration."""
    parts = max(1, min(parts, count // 4))
    return np.minimum(np.arange(count) * parts // max(count, 1), parts - 1)
