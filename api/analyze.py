"""Vercel Python serverless function: POST /api/analyze.

Request body (JSON):
  {"source": "dataset", "clip": "Test004", "params": {...}}
      Analyse a real UCSD Ped2 test clip against the routine model learned from the
      normal-only training clips. Returns results plus frame-level evaluation.

  {"source": "upload", "monitor": <frames>, "reference": <frames> | null, "params": {...}}
      Analyse user footage. With a reference clip of routine activity from the same camera
      the routine model is learned from it; without one the clip is clustered on its own.
      <frames> = {"data": b64(zlib(uint8)), "width": W, "height": H, "count": T, "fps": F}
"""

from __future__ import annotations

import os
import sys
from typing import Any

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from _lib import codec, pipeline  # noqa: E402
from _lib.http import JsonHandler  # noqa: E402

ALLOWED_FPS = {2.0, 4.0, 6.0, 8.0, 10.0}


def _decode(payload: Any, label: str) -> tuple[Any, float]:
    if not isinstance(payload, dict):
        raise codec.PayloadError(f"Missing '{label}' frames object.")
    try:
        width, height = int(payload["width"]), int(payload["height"])
        count, fps = int(payload["count"]), float(payload["fps"])
    except (KeyError, TypeError, ValueError) as exc:
        raise codec.PayloadError(f"'{label}' must include numeric width, height, count and fps.") from exc
    if fps not in ALLOWED_FPS:
        raise codec.PayloadError(f"Sampling rate must be one of {sorted(ALLOWED_FPS)} fps.")
    return codec.decode_frames(payload.get("data", ""), width, height, count), fps


def analyze(body: dict[str, Any]) -> dict[str, Any]:
    params = pipeline.Params.from_payload(body.get("params"))
    source = body.get("source")

    if source == "dataset":
        clip = body.get("clip")
        if not isinstance(clip, str):
            raise ValueError("Field 'clip' must name a dataset clip, e.g. 'Test004'.")
        return pipeline.run_dataset_clip(clip, params)

    if source == "upload":
        monitored, fps = _decode(body.get("monitor"), "monitor")
        reference = None
        if body.get("reference") is not None:
            reference, ref_fps = _decode(body["reference"], "reference")
            if ref_fps != fps:
                raise codec.PayloadError("Reference and monitored clips must use the same sampling rate.")
            if reference.shape[1:] != monitored.shape[1:]:
                raise codec.PayloadError("Reference and monitored clips must share the same frame size.")
        return pipeline.run_upload(monitored, reference, fps, params)

    raise ValueError("Field 'source' must be 'dataset' or 'upload'.")


class handler(JsonHandler):  # noqa: N801 — name required by the Vercel runtime
    handle_json = staticmethod(analyze)
