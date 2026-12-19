"""Robust scaling of outlier distances."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class RobustScale:
    median: float
    scale: float

    def z(self, distances: np.ndarray) -> np.ndarray:
        return (distances - self.median) / self.scale


def robust_scale(reference: np.ndarray) -> RobustScale:
    """Median / MAD scale of routine distances (MAD scaled to σ under normality)."""
    median = float(np.median(reference))
    mad = float(np.median(np.abs(reference - median))) * 1.4826
    scale = mad if mad > 1e-9 else (float(reference.std()) or 1.0)
    return RobustScale(median, scale)
