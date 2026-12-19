"""Lightweight edge-side person detection, tracking and behavior signals."""

from __future__ import annotations

import time
import threading
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import cv2
import numpy as np


@dataclass
class Track:
    id: int
    bbox: tuple[float, float, float, float]
    center: tuple[float, float]
    score: float
    last_seen: float
    stationary_since: float
    direction: str | None = None
    zones: set[str] = field(default_factory=set)
    loitering_reported: bool = False


def _inside(point: tuple[float, float], polygon: list[list[float]]) -> bool:
    x, y = point
    inside = False
    j = len(polygon) - 1
    for i, (xi, yi) in enumerate(polygon):
        xj, yj = polygon[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi:
            inside = not inside
        j = i
    return inside


class PedestrianTracker:
    """OpenCV's built-in HOG person detector plus a nearest-centroid track association."""

    def __init__(self, zones: list[dict[str, Any]], loiter_seconds: float, max_people: int = 24):
        self.zones = zones
        self.loiter_seconds = loiter_seconds
        self.max_people = max_people
        self.detector = cv2.HOGDescriptor()
        self.detector.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())
        self.tracks: dict[int, Track] = {}
        self.next_track_id = 1
        self.next_event_id = 1
        self.events: list[dict[str, Any]] = []
        self._lock = threading.Lock()
        self._people: list[dict[str, Any]] = []

    def _event(self, kind: str, track: Track, zone: str | None = None) -> None:
        self.events.insert(0, {
            "id": self.next_event_id,
            "kind": kind,
            "at": datetime.now(timezone.utc).isoformat(),
            "trackId": track.id,
            "zone": zone,
            "direction": track.direction,
            "stationarySeconds": round(max(0.0, time.monotonic() - track.stationary_since), 1),
        })
        self.next_event_id += 1
        del self.events[30:]

    def process(self, frame: np.ndarray) -> None:
        now = time.monotonic()
        boxes, weights = self.detector.detectMultiScale(
            frame, winStride=(8, 8), padding=(8, 8), scale=1.05, finalThreshold=2.0,
        )
        height, width = frame.shape[:2]
        detections = []
        for rect, score in zip(boxes[: self.max_people], weights[: self.max_people]):
            x, y, w, h = (int(v) for v in rect)
            detections.append(((x / width, y / height, w / width, h / height), float(score)))

        with self._lock:
            active = [track for track in self.tracks.values() if now - track.last_seen <= 2.5]
            candidates: list[tuple[float, int, int]] = []
            for di, (bbox, _) in enumerate(detections):
                cx, cy = bbox[0] + bbox[2] / 2, bbox[1] + bbox[3] / 2
                for ti, track in enumerate(active):
                    distance = ((cx - track.center[0]) ** 2 + (cy - track.center[1]) ** 2) ** 0.5
                    if distance <= max(0.08, track.bbox[2] * 0.8, track.bbox[3] * 0.5):
                        candidates.append((distance, di, ti))
            candidates.sort()
            detection_tracks: dict[int, Track] = {}
            used_detections: set[int] = set()
            used_tracks: set[int] = set()
            for _, di, ti in candidates:
                if di in used_detections or ti in used_tracks:
                    continue
                detection_tracks[di] = active[ti]
                used_detections.add(di)
                used_tracks.add(ti)

            people: list[dict[str, Any]] = []
            for di, (bbox, score) in enumerate(detections):
                x, y, w, h = bbox
                center = (x + w / 2, y + h / 2)
                track = detection_tracks.get(di)
                if track is None:
                    track = Track(self.next_track_id, bbox, center, score, now, now)
                    self.tracks[track.id] = track
                    self.next_track_id += 1
                else:
                    dx, dy = center[0] - track.center[0], center[1] - track.center[1]
                    if abs(dx) + abs(dy) > 0.012:
                        track.stationary_since = now
                        track.loitering_reported = False
                    if abs(dx) + abs(dy) > 0.02:
                        track.direction = ("right" if dx > 0 else "left") if abs(dx) >= abs(dy) else ("down" if dy > 0 else "up")
                    track.bbox, track.center, track.score, track.last_seen = bbox, center, score, now

                active_zones = {zone["id"] for zone in self.zones if _inside(center, zone["points"])}
                for zone in self.zones:
                    zone_id = zone["id"]
                    if zone_id in active_zones and zone_id not in track.zones:
                        self._event("zone_entry", track, zone["name"])
                track.zones = active_zones
                dwell = max(0.0, now - track.stationary_since)
                if dwell >= self.loiter_seconds and not track.loitering_reported:
                    self._event("loitering", track)
                    track.loitering_reported = True
                people.append({
                    "id": track.id,
                    "bbox": [round(v, 4) for v in track.bbox],
                    "score": round(track.score, 2),
                    "direction": track.direction,
                    "stationarySeconds": round(dwell, 1),
                    "zones": [zone["name"] for zone in self.zones if zone["id"] in track.zones],
                })

            for track_id, track in list(self.tracks.items()):
                if now - track.last_seen > 2.5:
                    del self.tracks[track_id]
            self._people = people

    def snapshot(self) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        with self._lock:
            return [dict(person) for person in self._people], [dict(event) for event in self.events]
