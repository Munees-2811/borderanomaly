# SENTINEL-PCA // Border Analytics

**PCA-Based Dimensionality Reduction of CCTV Video Features for Border Surveillance Anomaly Clustering**
Unsupervised learning project — Hindusthan Institute of Technology.

1. Extract high-dimensional visual and motion features from existing CCTV video streams.
2. Apply PCA to reduce dimensionality while preserving anomaly-relevant variance.
3. Cluster reduced representations to separate routine activity from anomalous border-crossing patterns.

## Pages

| Route | What it is |
| --- | --- |
| `/` | **Live dashboard** — 4 real CCTV feeds analysed in the browser in real time (PCA + HDBSCAN), motion boxes, anomaly banners, 12-camera matrix, interactive 3-D PCA subspace (rotate / filter), cumulative variance, live outlier score / reconstruction error, alert feed with severity gauges and frame snapshots, sector radar |
| `/overview` | Project objectives, methodology, real-world validation, feature space, architecture |
| `/lab` | Analysis Lab — per-clip analysis with ground-truth overlay, full benchmark with ROC, your own footage |

## Screenshots

### Live Dashboard (`/`)
![Live Dashboard](docs/screenshots/dashboard.png)

### Project Overview (`/overview`)
![Project Overview](docs/screenshots/overview.png)

### Analysis Lab (`/lab`)
![Analysis Lab](docs/screenshots/lab.png)

## Real-world dataset

Real border surveillance footage is classified, so the system uses the **UCSD Ped2** anomaly
detection dataset: real footage from a fixed, elevated CCTV camera over a pedestrian-only
walkway, where bicycles, skateboards, carts and vehicles are naturally occurring intrusions.
16 normal-only training videos (2,550 frames) · 12 test videos (2,010 frames, 1,648 labelled anomalous).

> V. Mahadevan, W. Li, V. Bhalodia and N. Vasconcelos. "Anomaly Detection in Crowded Scenes." CVPR 2010.

### Results — all 12 test videos (PCA + HDBSCAN, default parameters)

| Frame AUC | Precision | Recall | F1 | False-alarm rate |
| --- | --- | --- | --- | --- |
| 0.814 | 95.1% | 62.7% | 75.6% | 14.6% |

336-D features → 81 principal components (90.0% variance) → 3 HDBSCAN routine clusters → label −1 when z > 3.
All metrics and the HDBSCAN clustering are cross-checked against scikit-learn. Labels are used only for evaluation.

## Method

- **Features** (`api/_lib/features.py`, ported 1:1 to `lib/engine/features.ts`): 8-frame windows (0.8 s) → 336-D
  descriptor: cell intensity & texture, HOG, motion energy & peak, global motion, Lucas–Kanade optical flow, flow directions.
- **PCA** (`api/_lib/pca.py`): StandardScaler + SVD on routine footage; fewest components reaching the variance target.
- **HDBSCAN** (`api/_lib/hdbscan.py`): pure-NumPy implementation (identical labels to scikit-learn) clusters routine footage.
- **Outlier scoring** (`api/_lib/routine.py`): distance to the 5th-nearest clustered routine segment, robust z-scored on
  held-out routine footage (leave-one-clip-out). z > threshold ⇒ label **−1** (anomalous crossing).

## Live browser engine

`public/pca_weights.json` holds the StandardScaler, PCA basis, HDBSCAN routine points and calibration. The dashboard
samples each playing video frame by frame (10 fps) and runs features → PCA → reconstruction error → HDBSCAN −1 status in a
Web Worker (`lib/engine/`). Verified against Python on the live videos: score correlation 1.000, alert agreement 98.5%.

### Optional FastAPI backend

Set `NEXT_PUBLIC_API_URL` (e.g. in Vercel → Settings → Environment Variables) to a hosted copy of
`server/fastapi_app.py`. The dashboard then scores segments remotely and falls back to the browser engine whenever the
API is unreachable. Unset = browser engine only (default).

```bash
pip install -r server/requirements.txt
uvicorn server.fastapi_app:app --host 0.0.0.0 --port 8000
```

### Optional RTSP camera gateway

The dashboard can use actual RTSP cameras through `server/camera_gateway.py`. The gateway
keeps camera URLs and credentials on the camera-side host, reconnects to configured feeds,
and exposes browser-readable MJPEG streams. OpenCV's built-in HOG detector tracks pedestrians
at the edge; the dashboard shows person boxes, movement direction, configured zone entries,
and stationary loitering events alongside each camera's PCA score. With no gateway URL
configured, the dashboard continues to use the UCSD Ped2 demo feeds.

Install `server/requirements.txt` on a host that can reach the cameras. Configure cameras in
that host's environment (do not commit RTSP credentials):

```powershell
$env:CAMERAS_JSON='[{"id":"north-fence","name":"North Fence","rtspUrl":"rtsp://user:password@192.168.1.20:554/stream1","zones":[{"id":"restricted","name":"Restricted perimeter","points":[[0.72,0.18],[0.98,0.18],[0.98,0.95],[0.72,0.95]]}]}]'
$env:CAMERA_LOITER_SECONDS='15'
$env:CAMERA_DETECTION_INTERVAL_SECONDS='1.0'
$env:CAMERA_GATEWAY_ORIGINS='http://localhost:3000'
uvicorn camera_gateway:app --app-dir server --host 127.0.0.1 --port 5330
```

In the frontend environment, set `NEXT_PUBLIC_CAMERA_GATEWAY_URL` to the gateway's
browser-reachable base URL (locally, `http://127.0.0.1:5330`) and restart Next.js. The gateway
must allow the frontend origin in `CAMERA_GATEWAY_ORIGINS`. In a deployed setup, use HTTPS
and keep the gateway on a private network or behind an authenticated access layer; it serves
camera footage to allowed browser origins and is not intended to be exposed as a public,
unauthenticated service. MJPEG uses more bandwidth than HLS/WebRTC, so this is best suited to
small camera grids and local/edge deployments.

Zone polygons use normalized `[x, y]` points in the gateway's center-cropped 3:2 camera view.
The built-in HOG detector is a lightweight pedestrian detector; it does not identify vehicles
or provide reliable identity across long occlusions. Direction labels are relative to the image
(up/down/left/right). Detection cadence and loitering duration
can be adjusted with `CAMERA_DETECTION_INTERVAL_SECONDS` and `CAMERA_LOITER_SECONDS`.

For local development, start Next.js in another terminal:

```powershell
$env:NEXT_PUBLIC_CAMERA_GATEWAY_URL='http://127.0.0.1:5330'
npm run dev
```

## Run locally

```bash
npm install
pip install -r requirements.txt
npm run dev            # http://localhost:3000 + Python API on :5328
```

## Deploy to Vercel

Push to GitHub → Vercel → **Add New → Project** → import → keep the **Next.js** preset → **Deploy**.
`api/analyze.py` and `api/benchmark.py` become Python functions automatically; footage, posters and
`pca_weights.json` are static files in `public/`. No environment variables are required.

## Regenerating data (optional)

```bash
python3 scripts/prepare_ped2.py /path/to/UCSD_Anomaly_Dataset.v1p2/UCSDped2   # videos, features, weights, benchmark
python3 scripts/export_pca_weights.py                                       # weights only
python3 scripts/export_pca_weights.py --scaler s.joblib --pca p.joblib --baseline X.npy   # your own sklearn model
```

## Structure

```
app/                    / (dashboard) · /overview · /lab
components/dashboard/   live SENTINEL dashboard
components/lab, home/   Analysis Lab, overview sections
lib/engine/             browser PCA + HDBSCAN engine (features, scoring, worker, remote API)
api/                    Python serverless functions + _lib pipeline (features, PCA, HDBSCAN, metrics)
api/_data/ped2.npz      features extracted from the real UCSD Ped2 videos
public/                 dataset videos/posters/boxes, pca_weights.json
scripts/                dataset preparation, weight export, local Python dev server
server/                 optional FastAPI scoring backend
```
