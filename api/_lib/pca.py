"""Principal component analysis via singular value decomposition.

PCA is fitted on a *baseline* feature matrix (footage of routine activity) and then used
to project any other segments into the same reduced space.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class PCAModel:
    mean: np.ndarray  # (d,)
    scale: np.ndarray  # (d,)
    basis: np.ndarray  # (k, d) principal axes
    explained_ratio: np.ndarray  # full spectrum, (min(n, d),)
    cumulative: np.ndarray
    components: int

    @property
    def retained_variance(self) -> float:
        return float(self.cumulative[self.components - 1])

    def standardize(self, matrix: np.ndarray) -> np.ndarray:
        """Z-score with the baseline statistics.

        Unit-variance scaling lets features that are quiet during routine activity (for
        example motion in an area nobody normally crosses) carry full weight when they
        activate, which keeps rare intrusion variance inside the leading components.
        """
        return (matrix.astype(np.float64) - self.mean) / self.scale

    def transform(self, matrix: np.ndarray) -> np.ndarray:
        return self.standardize(matrix) @ self.basis.T

    def reconstruction_error(self, matrix: np.ndarray) -> np.ndarray:
        z = self.standardize(matrix)
        projected = z @ self.basis.T
        return ((z - projected @ self.basis) ** 2).mean(axis=1)


def fit_pca(baseline: np.ndarray, variance_threshold: float) -> PCAModel:
    """Fit PCA and keep the fewest components whose cumulative explained variance reaches the threshold."""
    n, d = baseline.shape
    mean = baseline.mean(axis=0).astype(np.float64)
    scale = baseline.std(axis=0).astype(np.float64)
    scale = np.where(scale < 1e-8, 1.0, scale)
    z = (baseline.astype(np.float64) - mean) / scale

    _, singular, vt = np.linalg.svd(z, full_matrices=False)
    variance = singular**2 / max(n - 1, 1)
    total = float(variance.sum())
    ratio = variance / total if total > 0 else np.zeros_like(variance)
    cumulative = np.cumsum(ratio)

    max_components = max(2, min(n - 1, d))
    k = int(np.clip(int(np.searchsorted(cumulative, variance_threshold) + 1), 2, max_components))
    return PCAModel(mean=mean, scale=scale, basis=vt[:k], explained_ratio=ratio, cumulative=cumulative, components=k)


def anomaly_variance_retention(model: PCAModel, routine: np.ndarray, anomalous: np.ndarray) -> float | None:
    """Share of anomalous segments' deviation from routine behaviour captured by the retained subspace."""
    if len(anomalous) == 0 or len(routine) == 0:
        return None
    routine_mean = model.standardize(routine).mean(axis=0)
    deviation = model.standardize(anomalous) - routine_mean
    projected = deviation @ model.basis.T
    total = float((deviation**2).sum())
    return float((projected**2).sum() / total) if total > 0 else None


def family_loadings(model: PCAModel, family_of_column: np.ndarray, family_count: int, top: int = 3) -> list[list[float]]:
    """For each of the first `top` components, the share of squared loading per feature family."""
    shares: list[list[float]] = []
    for axis in model.basis[:top]:
        weights = np.bincount(family_of_column, weights=axis**2, minlength=family_count)
        total = weights.sum()
        shares.append((weights / total if total > 0 else weights).tolist())
    return shares
