"""Encoding helpers for transporting grayscale frame stacks as compact JSON."""

from __future__ import annotations

import base64
import zlib

import numpy as np

MAX_FRAMES = 300
MAX_PIXELS = 160 * 90


class PayloadError(ValueError):
    """Raised when a client payload cannot be decoded into frames."""


def decode_frames(encoded: str, width: int, height: int, count: int) -> np.ndarray:
    """Decode base64(zlib(uint8 frames)) into a float32 array of shape (count, height, width) in [0, 1]."""
    if not isinstance(encoded, str) or not encoded:
        raise PayloadError("Frame data is missing.")
    if width <= 0 or height <= 0 or width * height > MAX_PIXELS:
        raise PayloadError(f"Frame size must be at most {MAX_PIXELS} pixels.")
    if count <= 0 or count > MAX_FRAMES:
        raise PayloadError(f"Frame count must be between 1 and {MAX_FRAMES}.")

    try:
        raw = zlib.decompress(base64.b64decode(encoded, validate=True))
    except (ValueError, zlib.error) as exc:
        raise PayloadError("Frame data is not valid base64-encoded deflate data.") from exc

    expected = width * height * count
    if len(raw) != expected:
        raise PayloadError(f"Expected {expected} bytes of frame data, received {len(raw)}.")

    frames = np.frombuffer(raw, dtype=np.uint8).reshape(count, height, width)
    return frames.astype(np.float32) / 255.0


def encode_frames(frames: np.ndarray) -> str:
    """Encode a float frame stack in [0, 1] as base64(zlib(uint8))."""
    data = np.clip(np.rint(frames * 255.0), 0, 255).astype(np.uint8).tobytes()
    return base64.b64encode(zlib.compress(data, 6)).decode("ascii")
