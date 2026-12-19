"""Access to the precomputed UCSD Ped2 real-world CCTV feature store.

`scripts/prepare_ped2.py` extracts features offline from the original TIFF frames with
exactly the same feature code used at request time, and writes them to api/_data/ped2.npz.

Dataset: UCSD Anomaly Detection Dataset, Ped2 subset — Mahadevan, Li, Bhalodia and
Vasconcelos, "Anomaly Detection in Crowded Scenes", CVPR 2010. Training clips contain only
normal activity; every test clip contains anomalous events with frame-level ground truth.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache

import numpy as np

from .features import Segment, make_segments

DATA_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "_data", "ped2.npz")


class DatasetError(ValueError):
    """Raised when a requested dataset clip does not exist."""


@dataclass(frozen=True)
class TestClip:
    clip_id: str
    features: np.ndarray  # (segments, d)
    labels: np.ndarray  # (frames,) uint8, 1 = anomalous frame
    segments: list[Segment]

    @property
    def frame_count(self) -> int:
        return int(len(self.labels))


@dataclass(frozen=True)
class Ped2Store:
    fps: float
    window: int
    stride: int
    width: int
    height: int
    train_features: np.ndarray
    train_groups: np.ndarray  # training clip index of every segment (leave-one-clip-out calibration)
    train_clip_count: int
    train_frame_count: int
    clips: dict[str, TestClip]

    def clip(self, clip_id: str) -> TestClip:
        try:
            return self.clips[clip_id]
        except KeyError as exc:
            raise DatasetError(f"Unknown dataset clip '{clip_id}'.") from exc


@lru_cache(maxsize=1)
def load_store() -> Ped2Store:
    data = np.load(DATA_PATH, allow_pickle=False)
    window, stride = int(data["window"]), int(data["stride"])
    clip_ids = [str(c) for c in data["test_clip_ids"]]
    seg_offsets = data["test_segment_offsets"]
    label_offsets = data["test_label_offsets"]
    clips: dict[str, TestClip] = {}
    for i, clip_id in enumerate(clip_ids):
        labels = data["test_labels"][label_offsets[i] : label_offsets[i + 1]].astype(np.uint8)
        clips[clip_id] = TestClip(
            clip_id=clip_id,
            features=data["test_features"][seg_offsets[i] : seg_offsets[i + 1]],
            labels=labels,
            segments=make_segments(len(labels), window, stride),
        )
    return Ped2Store(
        fps=float(data["fps"]),
        window=window,
        stride=stride,
        width=int(data["width"]),
        height=int(data["height"]),
        train_features=data["train_features"],
        train_groups=data["train_segment_clip"],
        train_clip_count=int(data["train_clip_count"]),
        train_frame_count=int(data["train_frame_count"]),
        clips=clips,
    )
