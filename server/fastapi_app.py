"""Optional hosted backend for the SENTINEL-PCA dashboard (FastAPI).

The dashboard always works without it: PCA + HDBSCAN scoring runs in the browser. When the
environment variable NEXT_PUBLIC_API_URL points at this service, the dashboard sends each
segment's 336-D feature vector here and displays the server's scores instead.

Run locally:
    pip install -r server/requirements.txt
    uvicorn server.fastapi_app:app --host 0.0.0.0 --port 8000

Endpoints
    GET  /health  → {"status": "ok", "model": {...}}
    POST /score   → body {"features": [[336 floats], ...]}
                    returns {"results": [{"z", "label", "reconstructionError", "pc": [3 floats]}]}
"""

from __future__ import annotations

import os
import sys

import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "api"))

from _lib import features, pipeline, routine  # noqa: E402

PARAMS = pipeline.Params()
MODEL = pipeline.ped2_routine_model(PARAMS.variance_threshold, PARAMS.min_cluster_size)
MAX_BATCH = 64

app = FastAPI(title="SENTINEL-PCA scoring API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("ALLOWED_ORIGINS", "*").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class ScoreRequest(BaseModel):
    features: list[list[float]] = Field(..., min_length=1, max_length=MAX_BATCH)


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "model": {
            "method": "PCA + HDBSCAN",
            "components": MODEL.pca.components,
            "retainedVariance": MODEL.pca.retained_variance,
            "clusters": MODEL.n_clusters,
            "zThreshold": PARAMS.z_threshold,
        },
    }


@app.post("/score")
def score(request: ScoreRequest) -> dict:
    matrix = np.asarray(request.features, dtype=np.float64)
    if matrix.ndim != 2 or matrix.shape[1] != features.FEATURE_DIM:
        raise HTTPException(status_code=422, detail=f"Each feature vector must have {features.FEATURE_DIM} values.")
    if not np.isfinite(matrix).all():
        raise HTTPException(status_code=422, detail="Feature vectors must contain finite numbers.")
    scored = routine.score(MODEL, matrix, PARAMS.z_threshold)
    return {
        "results": [
            {
                "z": float(scored.z[i]),
                "label": int(scored.labels[i]),
                "reconstructionError": float(scored.reconstruction_error[i]),
                "pc": [float(v) for v in scored.scores[i, :3]],
            }
            for i in range(len(matrix))
        ]
    }
