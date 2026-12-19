"""High-dimensional visual and motion feature extraction from grayscale frame stacks.

Each analysis segment is a sliding temporal window of frames. For every window a
fixed-length descriptor is built from eight feature families:

* appearance.mean     – mean intensity of each spatial grid cell (middle frame)
* appearance.texture  – intensity standard deviation of each grid cell
* gradient.hog        – 9-bin gradient-orientation histograms per image quadrant
* motion.energy       – mean absolute frame difference of each grid cell
* motion.peak         – peak frame-difference energy of each grid cell
* motion.global       – global motion statistics across the window
* motion.flow         – Lucas–Kanade optical flow (u, v) of each grid cell
* motion.direction    – magnitude-weighted 8-bin histogram of flow directions
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

GRID_COLS = 8
GRID_ROWS = 6
HOG_BINS = 9
FLOW_BINS = 8
MOTION_THRESHOLD = 0.04
LK_REGULARISATION = 1e-3


@dataclass(frozen=True)
class FeatureFamily:
    key: str
    label: str
    dims: int


FAMILIES: tuple[FeatureFamily, ...] = (
    FeatureFamily("appearance.mean", "Appearance · cell intensity", GRID_COLS * GRID_ROWS),
    FeatureFamily("appearance.texture", "Appearance · cell texture", GRID_COLS * GRID_ROWS),
    FeatureFamily("gradient.hog", "Gradient orientation (HOG)", HOG_BINS * 4),
    FeatureFamily("motion.energy", "Motion · mean energy", GRID_COLS * GRID_ROWS),
    FeatureFamily("motion.peak", "Motion · peak energy", GRID_COLS * GRID_ROWS),
    FeatureFamily("motion.global", "Motion · global statistics", 4),
    FeatureFamily("motion.flow", "Motion · optical flow (u, v)", GRID_COLS * GRID_ROWS * 2),
    FeatureFamily("motion.direction", "Motion · direction histogram", FLOW_BINS),
)

FEATURE_DIM = sum(f.dims for f in FAMILIES)


def family_index() -> np.ndarray:
    """Return an array mapping each feature column to its family position."""
    return np.concatenate([np.full(f.dims, i, dtype=np.int32) for i, f in enumerate(FAMILIES)])


@dataclass(frozen=True)
class Segment:
    index: int
    start: int
    end: int  # inclusive frame index


def make_segments(frame_count: int, window: int, stride: int) -> list[Segment]:
    if window < 3:
        raise ValueError("Window must contain at least 3 frames.")
    if stride < 1:
        raise ValueError("Stride must be at least 1 frame.")
    starts = range(0, frame_count - window + 1, stride)
    return [Segment(i, s, s + window - 1) for i, s in enumerate(starts)]


def _cell_reduce(values: np.ndarray, reducer: str) -> np.ndarray:
    """Reduce the last two (H, W) axes into a GRID_ROWS × GRID_COLS grid."""
    h, w = values.shape[-2:]
    row_edges = np.linspace(0, h, GRID_ROWS + 1).astype(int)
    col_edges = np.linspace(0, w, GRID_COLS + 1).astype(int)
    out = np.empty(values.shape[:-2] + (GRID_ROWS, GRID_COLS), dtype=np.float32)
    for r in range(GRID_ROWS):
        for c in range(GRID_COLS):
            cell = values[..., row_edges[r] : row_edges[r + 1], col_edges[c] : col_edges[c + 1]]
            out[..., r, c] = cell.mean(axis=(-2, -1)) if reducer == "mean" else cell.std(axis=(-2, -1))
    return out


def _box_blur(frames: np.ndarray) -> np.ndarray:
    padded = np.pad(frames, ((0, 0), (1, 1), (1, 1)), mode="edge")
    acc = np.zeros_like(frames)
    for dy in range(3):
        for dx in range(3):
            acc += padded[:, dy : dy + frames.shape[1], dx : dx + frames.shape[2]]
    return acc / 9.0


def _hog(frame: np.ndarray) -> np.ndarray:
    gy, gx = np.gradient(frame)
    magnitude = np.hypot(gx, gy)
    orientation = np.mod(np.arctan2(gy, gx), np.pi)
    bins = np.minimum((orientation / np.pi * HOG_BINS).astype(int), HOG_BINS - 1)
    h, w = frame.shape
    hy, hx = h // 2, w // 2
    histograms = []
    for ys, xs in ((slice(0, hy), slice(0, hx)), (slice(0, hy), slice(hx, w)),
                   (slice(hy, h), slice(0, hx)), (slice(hy, h), slice(hx, w))):
        hist = np.bincount(bins[ys, xs].ravel(), weights=magnitude[ys, xs].ravel(), minlength=HOG_BINS)
        norm = np.linalg.norm(hist)
        histograms.append(hist / norm if norm > 1e-8 else hist)
    return np.concatenate(histograms).astype(np.float32)


def _cell_sums(values: np.ndarray) -> np.ndarray:
    h, w = values.shape[-2:]
    row_edges = np.linspace(0, h, GRID_ROWS + 1).astype(int)
    col_edges = np.linspace(0, w, GRID_COLS + 1).astype(int)
    out = np.empty(values.shape[:-2] + (GRID_ROWS, GRID_COLS), dtype=np.float64)
    for r in range(GRID_ROWS):
        for c in range(GRID_COLS):
            out[..., r, c] = values[..., row_edges[r] : row_edges[r + 1], col_edges[c] : col_edges[c + 1]].sum(
                axis=(-2, -1)
            )
    return out


def _lucas_kanade(window: np.ndarray) -> np.ndarray:
    """Per-cell Lucas–Kanade flow for each consecutive frame pair. Returns (T-1, rows, cols, 2)."""
    a, b = window[:-1], window[1:]
    mid = (a + b) / 2.0
    iy, ix = np.gradient(mid, axis=(1, 2))
    it = b - a

    sxx = _cell_sums(ix * ix) + LK_REGULARISATION
    syy = _cell_sums(iy * iy) + LK_REGULARISATION
    sxy = _cell_sums(ix * iy)
    sxt = _cell_sums(ix * it)
    syt = _cell_sums(iy * it)

    det = sxx * syy - sxy * sxy
    det = np.where(np.abs(det) < 1e-9, 1e-9, det)
    u = (-syy * sxt + sxy * syt) / det
    v = (sxy * sxt - sxx * syt) / det
    flow = np.stack([u, v], axis=-1)
    return np.clip(flow, -4.0, 4.0).astype(np.float32)


def _window_descriptor(window: np.ndarray) -> tuple[np.ndarray, float]:
    middle = window[len(window) // 2]
    appearance_mean = _cell_reduce(middle, "mean").ravel()
    appearance_texture = _cell_reduce(middle, "std").ravel()
    hog = _hog(middle)

    diffs = np.abs(np.diff(window, axis=0))
    cell_energy = _cell_reduce(diffs, "mean")  # (T-1, rows, cols)
    motion_energy = cell_energy.mean(axis=0).ravel()
    motion_peak = cell_energy.max(axis=0).ravel()

    per_frame = diffs.mean(axis=(1, 2))
    active_ratio = float((diffs > MOTION_THRESHOLD).mean())
    motion_global = np.array([per_frame.mean(), per_frame.std(), per_frame.max(), active_ratio], dtype=np.float32)

    flow = _lucas_kanade(_box_blur(window))
    weights = np.clip(cell_energy / MOTION_THRESHOLD, 0.0, 1.0)[..., None]
    flow_weighted = (flow * weights).mean(axis=0)
    motion_flow = flow_weighted.reshape(-1)

    magnitude = np.hypot(flow[..., 0], flow[..., 1]) * weights[..., 0]
    angle = np.mod(np.arctan2(flow[..., 1], flow[..., 0]), 2.0 * np.pi)
    flow_bins = np.minimum((angle / (2.0 * np.pi) * FLOW_BINS).astype(int), FLOW_BINS - 1)
    direction = np.bincount(flow_bins.ravel(), weights=magnitude.ravel(), minlength=FLOW_BINS)
    total = direction.sum()
    direction = (direction / total if total > 1e-8 else direction).astype(np.float32)

    descriptor = np.concatenate(
        [appearance_mean, appearance_texture, hog, motion_energy, motion_peak, motion_global, motion_flow, direction]
    ).astype(np.float32)
    return descriptor, float(per_frame.mean())


def extract_features(frames: np.ndarray, segments: list[Segment]) -> tuple[np.ndarray, np.ndarray]:
    """Return (feature matrix [n_segments × FEATURE_DIM], mean motion energy per segment)."""
    matrix = np.empty((len(segments), FEATURE_DIM), dtype=np.float32)
    motion = np.empty(len(segments), dtype=np.float32)
    for seg in segments:
        matrix[seg.index], motion[seg.index] = _window_descriptor(frames[seg.start : seg.end + 1])
    return matrix, motion
