"""RTSP to MJPEG gateway for the SENTINEL-PCA browser dashboard.

Keep this service on a host that can reach the cameras. RTSP URLs and credentials are
read from CAMERAS_JSON on that host and are never returned to the browser.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import threading
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import Any, AsyncIterator

import cv2
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from object_tracking import PedestrianTracker
from pydantic import BaseModel, Field


@dataclass(frozen=True)
class CameraConfig:
    id: str
    name: str
    rtsp_url: str
    zones: list[dict[str, Any]]


def _validate_camera(row: dict[str, Any], seen: set[str]) -> CameraConfig:
    camera_id, name, url = row.get("id"), row.get("name"), row.get("rtspUrl")
    if not isinstance(camera_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", camera_id):
        raise ValueError("Camera ids may contain only letters, numbers, underscores and hyphens.")
    if camera_id in seen:
        raise ValueError(f"Duplicate camera id: {camera_id}")
    if not isinstance(name, str) or not name.strip() or len(name) > 80:
        raise ValueError(f"Camera '{camera_id}' needs a name of 1 to 80 characters.")
    if not isinstance(url, str) or not url.startswith(("rtsp://", "rtsps://")):
        raise ValueError(f"Camera '{camera_id}' must use an rtsp:// or rtsps:// URL.")
    zones_raw = row.get("zones", [])
    if not isinstance(zones_raw, list) or len(zones_raw) > 20:
        raise ValueError(f"Camera '{camera_id}' zones must be an array of at most 20 polygons.")
    zones: list[dict[str, Any]] = []
    zone_ids: set[str] = set()
    for zone in zones_raw:
        if not isinstance(zone, dict):
            raise ValueError(f"Camera '{camera_id}' zones must be objects.")
        zone_id, zone_name, points = zone.get("id"), zone.get("name"), zone.get("points")
        if not isinstance(zone_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", zone_id) or zone_id in zone_ids:
            raise ValueError(f"Camera '{camera_id}' has an invalid or duplicate zone id.")
        if not isinstance(zone_name, str) or not zone_name.strip() or len(zone_name) > 80:
            raise ValueError(f"Zone '{zone_id}' needs a name of 1 to 80 characters.")
        if not isinstance(points, list) or not 3 <= len(points) <= 64:
            raise ValueError(f"Zone '{zone_id}' needs 3 to 64 normalized polygon points.")
        polygon: list[list[float]] = []
        for point in points:
            if not isinstance(point, list) or len(point) != 2 or any(not isinstance(v, (int, float)) or isinstance(v, bool) or not 0 <= v <= 1 for v in point):
                raise ValueError(f"Zone '{zone_id}' points must be [x, y] pairs in the 0..1 range.")
            polygon.append([float(point[0]), float(point[1])])
        zones.append({"id": zone_id, "name": zone_name.strip(), "points": polygon})
        zone_ids.add(zone_id)
    return CameraConfig(camera_id, name.strip(), url, zones)


def load_cameras() -> list[CameraConfig]:
    raw = os.environ.get("CAMERAS_JSON", "[]")
    try:
        rows = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise RuntimeError("CAMERAS_JSON must be a JSON array of camera objects.") from exc
    if not isinstance(rows, list) or len(rows) > 32:
        raise RuntimeError("CAMERAS_JSON must contain between 0 and 32 cameras.")
    cameras: list[CameraConfig] = []
    seen: set[str] = set()
    for row in rows:
        if not isinstance(row, dict):
            raise RuntimeError("Each camera must be an object with id, name and rtspUrl fields.")
        try:
            config = _validate_camera(row, seen)
        except ValueError as exc:
            raise RuntimeError(str(exc)) from exc
        cameras.append(config)
        seen.add(config.id)
    return cameras


class CameraCapture:
    """Maintain one reconnecting RTSP reader and share its latest JPEG with viewers."""

    def __init__(self, config: CameraConfig, width: int, quality: int, detection_interval: float, loiter_seconds: float):
        self.config = config
        self.width = width
        self.quality = quality
        self._lock = threading.Lock()
        self._jpeg: bytes | None = None
        self._connected = False
        self.tracker = PedestrianTracker(config.zones, loiter_seconds)
        self.detection_interval = detection_interval
        self._stopping = threading.Event()
        self._thread = threading.Thread(target=self._run, name=f"camera-{config.id}", daemon=True)

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stopping.set()
        self._thread.join(timeout=3)

    def snapshot(self) -> tuple[bytes | None, bool, list[dict[str, Any]], list[dict[str, Any]]]:
        with self._lock:
            jpeg, connected = self._jpeg, self._connected
        people, events = self.tracker.snapshot()
        return jpeg, connected, people if connected else [], events

    def _run(self) -> None:
        while not self._stopping.is_set():
            timeout_params: list[int] = []
            if hasattr(cv2, "CAP_PROP_OPEN_TIMEOUT_MSEC"):
                timeout_params.extend([cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 5000])
            if hasattr(cv2, "CAP_PROP_READ_TIMEOUT_MSEC"):
                timeout_params.extend([cv2.CAP_PROP_READ_TIMEOUT_MSEC, 5000])
            try:
                capture = cv2.VideoCapture(self.config.rtsp_url, cv2.CAP_FFMPEG, timeout_params)
            except TypeError:
                capture = cv2.VideoCapture(self.config.rtsp_url, cv2.CAP_FFMPEG)
            last_detection = 0.0
            try:
                while not self._stopping.is_set() and capture.isOpened():
                    ok, frame = capture.read()
                    if not ok or frame is None:
                        break
                    height, width = frame.shape[:2]
                    if width / height > 1.5:
                        crop_width = int(height * 1.5)
                        left = (width - crop_width) // 2
                        frame = frame[:, left : left + crop_width]
                    else:
                        crop_height = int(width / 1.5)
                        top = (height - crop_height) // 2
                        frame = frame[top : top + crop_height, :]
                    height, width = frame.shape[:2]
                    target_width = min(self.width, width)
                    target_height = max(1, round(height * target_width / width))
                    if target_width != width:
                        frame = cv2.resize(frame, (target_width, target_height), interpolation=cv2.INTER_AREA)
                    ok, encoded = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, self.quality])
                    if ok:
                        with self._lock:
                            self._jpeg = encoded.tobytes()
                            self._connected = True
                    if time.monotonic() - last_detection >= self.detection_interval:
                        self.tracker.process(frame)
                        last_detection = time.monotonic()
            finally:
                capture.release()
                with self._lock:
                    self._connected = False
            if not self._stopping.wait(1.5):
                continue


class CameraManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._started = False
        self.cameras = load_cameras()
        self.width = int(os.environ.get("CAMERA_STREAM_WIDTH", "640"))
        self.quality = int(os.environ.get("CAMERA_STREAM_JPEG_QUALITY", "75"))
        if not 160 <= self.width <= 1920:
            raise RuntimeError("CAMERA_STREAM_WIDTH must be between 160 and 1920.")
        if not 30 <= self.quality <= 95:
            raise RuntimeError("CAMERA_STREAM_JPEG_QUALITY must be between 30 and 95.")
        self.detection_interval = float(os.environ.get("CAMERA_DETECTION_INTERVAL_SECONDS", "1.0"))
        self.loiter_seconds = float(os.environ.get("CAMERA_LOITER_SECONDS", "15"))
        if not 0.25 <= self.detection_interval <= 10:
            raise RuntimeError("CAMERA_DETECTION_INTERVAL_SECONDS must be between 0.25 and 10.")
        if not 5 <= self.loiter_seconds <= 300:
            raise RuntimeError("CAMERA_LOITER_SECONDS must be between 5 and 300.")
        self.readers = {
            camera.id: CameraCapture(camera, self.width, self.quality, self.detection_interval, self.loiter_seconds)
            for camera in self.cameras
        }

    def start(self) -> None:
        with self._lock:
            self._started = True
            readers = list(self.readers.values())
        for reader in readers:
            reader.start()

    def stop(self) -> None:
        with self._lock:
            self._started = False
            readers = list(self.readers.values())
        for reader in readers:
            reader.stop()

    def list_readers(self) -> list[CameraCapture]:
        with self._lock:
            return list(self.readers.values())

    def get_reader(self, camera_id: str) -> CameraCapture | None:
        with self._lock:
            return self.readers.get(camera_id)

    def add_camera(self, payload: dict[str, Any]) -> CameraConfig:
        with self._lock:
            if len(self.readers) >= 32:
                raise ValueError("Maximum of 32 cameras reached.")
            row = dict(payload)
            if not row.get("id"):
                slug = re.sub(r"[^A-Za-z0-9_-]+", "-", str(row.get("name", "cam")).strip().lower()).strip("-") or "cam"
                base = slug[:40]
                candidate = base
                suffix = 2
                while candidate in self.readers:
                    candidate = f"{base}-{suffix}"
                    suffix += 1
                row["id"] = candidate
            config = _validate_camera(row, set(self.readers.keys()))
            reader = CameraCapture(config, self.width, self.quality, self.detection_interval, self.loiter_seconds)
            self.cameras.append(config)
            self.readers[config.id] = reader
            started = self._started
        if started:
            reader.start()
        return config

    def remove_camera(self, camera_id: str) -> bool:
        with self._lock:
            reader = self.readers.pop(camera_id, None)
            if reader is None:
                return False
            self.cameras = [cam for cam in self.cameras if cam.id != camera_id]
        reader.stop()
        return True


manager = CameraManager()


class AddCameraRequest(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=80)
    rtspUrl: str = Field(..., min_length=8)
    zones: list[dict[str, Any]] = Field(default_factory=list)


@asynccontextmanager
async def lifespan(_: FastAPI):
    manager.start()
    try:
        yield
    finally:
        manager.stop()


app = FastAPI(title="SENTINEL-PCA camera gateway", version="1.0.0", lifespan=lifespan)
origins = [origin.strip() for origin in os.environ.get("CAMERA_GATEWAY_ORIGINS", "http://localhost:3000").split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)


def _serialize_camera(reader: CameraCapture) -> dict[str, Any]:
    _, connected, people, events = reader.snapshot()
    return {
        "id": reader.config.id,
        "name": reader.config.name,
        "connected": connected,
        "people": people,
        "events": events,
        "zones": [{"id": zone["id"], "name": zone["name"], "points": zone["points"]} for zone in reader.config.zones],
        "streamUrl": f"/streams/{reader.config.id}.mjpeg",
    }


@app.get("/health")
def health() -> dict:
    readers = manager.list_readers()
    connected = sum(reader.snapshot()[1] for reader in readers)
    return {"status": "ok" if connected else "waiting", "configured": len(readers), "connected": connected}


@app.get("/cameras")
def cameras() -> dict:
    return {"cameras": [_serialize_camera(reader) for reader in manager.list_readers()]}


@app.post("/cameras", status_code=201)
def add_camera(request: AddCameraRequest) -> dict:
    try:
        config = manager.add_camera(request.model_dump(exclude_none=True))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    reader = manager.get_reader(config.id)
    if reader is None:
        raise HTTPException(status_code=500, detail="Camera could not be registered.")
    return {"camera": _serialize_camera(reader)}


@app.delete("/cameras/{camera_id}")
def delete_camera(camera_id: str) -> dict:
    if not manager.remove_camera(camera_id):
        raise HTTPException(status_code=404, detail="Unknown camera id.")
    return {"removed": camera_id}


async def stream_frames(camera_id: str) -> AsyncIterator[bytes]:
    reader = manager.get_reader(camera_id)
    if reader is None:
        return
    last_frame: bytes | None = None
    while True:
        if manager.get_reader(camera_id) is None:
            break
        frame, connected, _, _ = reader.snapshot()
        if frame is not None and frame is not last_frame:
            last_frame = frame
            yield b"--frame\r\nContent-Type: image/jpeg\r\nContent-Length: " + str(len(frame)).encode() + b"\r\n\r\n" + frame + b"\r\n"
        elif not connected:
            await asyncio.sleep(0.15)
            continue
        else:
            await asyncio.sleep(0.02)


@app.get("/streams/{camera_id}.mjpeg")
def stream(camera_id: str) -> StreamingResponse:
    if manager.get_reader(camera_id) is None:
        raise HTTPException(status_code=404, detail="Unknown camera id.")
    return StreamingResponse(
        stream_frames(camera_id),
        media_type="multipart/x-mixed-replace; boundary=frame",
        headers={"Cache-Control": "no-store, no-cache, must-revalidate", "X-Accel-Buffering": "no"},
    )
