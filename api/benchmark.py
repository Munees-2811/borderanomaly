"""Vercel Python serverless function: POST /api/benchmark.

Request body: {"params": {...}}
Evaluates the routine model (learned from the normal-only UCSD Ped2 training clips) on all
12 real test clips against the official frame-level ground truth and returns AUC, ROC curve,
precision / recall / F1, false-alarm rate and a per-clip breakdown.
"""

from __future__ import annotations

import os
import sys
from typing import Any

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from _lib import pipeline  # noqa: E402
from _lib.http import JsonHandler  # noqa: E402


def benchmark(body: dict[str, Any]) -> dict[str, Any]:
    return pipeline.run_benchmark(pipeline.Params.from_payload(body.get("params")))


class handler(JsonHandler):  # noqa: N801 — name required by the Vercel runtime
    handle_json = staticmethod(benchmark)
