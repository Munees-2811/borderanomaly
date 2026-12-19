"""Export the routine model (StandardScaler + PCA + HDBSCAN baseline) to public/pca_weights.json.

The browser engine (lib/engine/pcaEngine.ts) loads this file to run PCA projection,
reconstruction error and HDBSCAN outlier (-1) scoring live in TypeScript.

Usage
  # 1) From this project's real UCSD Ped2 feature store (default):
  python3 scripts/export_pca_weights.py

  # 2) From your own fitted scikit-learn StandardScaler + PCA (optional, needs joblib):
  python3 scripts/export_pca_weights.py --scaler scaler.joblib --pca pca.joblib \
      --baseline baseline_features.npy [--groups baseline_groups.npy] [--min-cluster-size 25]

  In mode 2 the baseline must be routine-only footage described with the same 336-D features
  (api/_lib/features.py). HDBSCAN clustering and calibration are computed in your PCA space.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from typing import Any

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "api"))

from _lib import dataset, features, pca, pipeline, routine  # noqa: E402
from _lib.cluster import robust_scale  # noqa: E402
from _lib.hdbscan import hdbscan  # noqa: E402

OUTPUT = os.path.join(ROOT, "public", "pca_weights.json")
MAX_SCATTER_POINTS = 900


def _round(values: np.ndarray, digits: int) -> list[Any]:
    return np.round(np.asarray(values, dtype=np.float64), digits).tolist()


def _significant(values: np.ndarray, digits: int = 8) -> list[float]:
    """Round to significant digits — keeps tiny scaler values exact enough for z-scoring."""
    return [float(f"{v:.{digits}g}") for v in np.asarray(values, dtype=np.float64).ravel()]


def build_weights(
    model: routine.RoutineModel,
    baseline_features: np.ndarray,
    frame: dict[str, Any],
    source: str,
    z_threshold: float = pipeline.DEFAULT_Z_THRESHOLD,
) -> dict[str, Any]:
    p = model.pca
    recon = robust_scale(p.reconstruction_error(baseline_features))
    sample = np.linspace(0, model.baseline_count - 1, min(MAX_SCATTER_POINTS, model.baseline_count)).astype(int)
    centroids = [model.clustered_scores[model.clustered_labels == j, :3].mean(axis=0) for j in range(model.n_clusters)]
    return {
        "version": 1,
        "source": source,
        "method": "PCA + HDBSCAN",
        "frame": frame,
        "features": {
            "dimension": features.FEATURE_DIM,
            "gridCols": features.GRID_COLS,
            "gridRows": features.GRID_ROWS,
            "hogBins": features.HOG_BINS,
            "flowBins": features.FLOW_BINS,
            "motionThreshold": features.MOTION_THRESHOLD,
            "lkRegularisation": features.LK_REGULARISATION,
            "families": [{"key": f.key, "label": f.label, "dims": f.dims} for f in features.FAMILIES],
        },
        "scaler": {"mean": _significant(p.mean), "scale": _significant(p.scale)},
        "pca": {
            "components": p.components,
            "retainedVariance": p.retained_variance,
            "explainedRatio": _round(p.explained_ratio[:120], 6),
            "cumulative": _round(p.cumulative[:120], 6),
            "basis": [_significant(row, 7) for row in p.basis],
        },
        "hdbscan": {
            "minClusterSize": model.min_cluster_size,
            "minSamples": routine.MIN_SAMPLES,
            "neighbors": model.k,
            "clusters": model.n_clusters,
            "baselineNoise": int((model.baseline_labels == -1).sum()),
            "points": [_round(row, 4) for row in model.clustered_scores],
            "labels": model.clustered_labels.astype(int).tolist(),
        },
        "calibration": {"median": model.scale.median, "scale": model.scale.scale, "zThreshold": z_threshold},
        "reconstruction": {"median": recon.median, "scale": recon.scale},
        "baseline3d": [[*_round(model.baseline_scores[i, :3], 3), int(model.baseline_labels[i])] for i in sample],
        "centroids3d": [_round(c, 3) for c in centroids],
    }


def export_ped2(path: str = OUTPUT) -> dict[str, Any]:
    dataset.load_store.cache_clear()
    pipeline.ped2_routine_model.cache_clear()
    store = dataset.load_store()
    params = pipeline.Params()
    model = pipeline.ped2_routine_model(params.variance_threshold, params.min_cluster_size)
    weights = build_weights(
        model,
        store.train_features,
        {"width": store.width, "height": store.height, "fps": store.fps, "window": store.window, "stride": store.stride},
        f"UCSD Ped2 — {store.train_clip_count} normal-only training clips ({store.train_frame_count} frames)",
        params.z_threshold,
    )
    _write(weights, path)
    return weights


def export_sklearn(args: argparse.Namespace, path: str = OUTPUT) -> dict[str, Any]:
    import joblib  # optional dependency, only needed for this mode

    scaler = joblib.load(args.scaler)
    sk_pca = joblib.load(args.pca)
    baseline = np.load(args.baseline).astype(np.float64)
    if baseline.ndim != 2 or baseline.shape[1] != features.FEATURE_DIM:
        raise SystemExit(f"Baseline features must be an (n × {features.FEATURE_DIM}) matrix.")
    groups = np.load(args.groups) if args.groups else routine.contiguous_groups(len(baseline))

    ratio = np.asarray(sk_pca.explained_variance_ratio_, dtype=np.float64)
    scale = np.asarray(scaler.scale_, dtype=np.float64)
    model_pca = pca.PCAModel(
        mean=np.asarray(scaler.mean_, dtype=np.float64),
        scale=np.where(scale < 1e-8, 1.0, scale),
        basis=np.asarray(sk_pca.components_, dtype=np.float64),
        explained_ratio=ratio,
        cumulative=np.cumsum(ratio),
        components=int(sk_pca.n_components_),
    )

    scores = model_pca.transform(baseline)
    labels = hdbscan(scores, args.min_cluster_size, routine.MIN_SAMPLES).labels
    if labels.max() < 0:
        labels = np.zeros(len(scores), dtype=np.int64)
    clustered = labels >= 0

    held_out = np.empty(len(scores))
    for g in np.unique(groups):
        mask = groups == g
        reference = scores[clustered & ~mask]
        if len(reference) < routine.K_NEIGHBORS:
            reference = scores[~mask] if (~mask).any() else scores[clustered]
        held_out[mask], _ = routine._kth_distance(scores[mask], reference, routine.K_NEIGHBORS)  # noqa: SLF001

    model = routine.RoutineModel(
        pca=model_pca,
        baseline_scores=scores,
        baseline_labels=labels,
        clustered_scores=scores[clustered],
        clustered_labels=labels[clustered],
        n_clusters=int(labels.max() + 1),
        min_cluster_size=args.min_cluster_size,
        scale=robust_scale(held_out),
        k=routine.K_NEIGHBORS,
    )
    weights = build_weights(
        model, baseline, {"width": 120, "height": 80, "fps": args.fps, "window": 8, "stride": 2}, "Custom scikit-learn model"
    )
    _write(weights, path)
    return weights


def _write(weights: dict[str, Any], path: str) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as fh:
        json.dump(weights, fh, separators=(",", ":"))
    print(
        f"Wrote {path} ({os.path.getsize(path) / 1024:.0f} KB): {weights['pca']['components']} components, "
        f"{weights['hdbscan']['clusters']} HDBSCAN clusters, {len(weights['hdbscan']['points'])} routine points"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--scaler", help="joblib file with a fitted sklearn StandardScaler")
    parser.add_argument("--pca", help="joblib file with a fitted sklearn PCA")
    parser.add_argument("--baseline", help=".npy routine-only feature matrix (n × 336)")
    parser.add_argument("--groups", help="optional .npy recording-group id per baseline row")
    parser.add_argument("--min-cluster-size", type=int, default=25)
    parser.add_argument("--fps", type=float, default=10.0)
    parser.add_argument("--output", default=OUTPUT)
    cli = parser.parse_args()
    if cli.scaler or cli.pca or cli.baseline:
        if not (cli.scaler and cli.pca and cli.baseline):
            parser.error("--scaler, --pca and --baseline must be given together")
        export_sklearn(cli, cli.output)
    else:
        export_ped2(cli.output)
