"""Vercel Python serverless function & local dev endpoint: /api/incidents."""

from __future__ import annotations

import os
import sys
from typing import Any

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from _lib import incidents  # noqa: E402
from _lib.http import JsonHandler  # noqa: E402


def handle_incidents(body: dict[str, Any]) -> dict[str, Any]:
    action = body.get("action")
    if action == "upsert":
        payload = body.get("incident")
        if not isinstance(payload, dict):
            raise ValueError("Field 'incident' must be an object.")
        return {"incident": incidents.upsert_incident(payload)}

    if action in ("acknowledge", "assign", "resolve", "reopen"):
        inc_id = body.get("id")
        if not isinstance(inc_id, str):
            raise ValueError("Field 'id' must be a string.")
        return {"incident": incidents.update_incident_triage(inc_id, action, body)}

    if action == "save_settings":
        settings = body.get("settings")
        if not isinstance(settings, dict):
            raise ValueError("Field 'settings' must be an object.")
        return {"settings": incidents.save_settings(settings)}

    if action == "test_notification":
        settings = body.get("settings")
        cfg = incidents.save_settings(settings) if isinstance(settings, dict) else incidents.get_settings()
        sample = {
            "id": "test-notification",
            "camera": 0,
            "cameraLabel": "CAM 01 (Test)",
            "startedAt": incidents._utc_now(),
            "endedAt": None,
            "peakZ": 4.25,
            "reconstructionError": 0.142,
            "severity": "high",
            "segments": 1,
            "status": "open",
            "assignee": None,
        }
        return {"delivery": incidents.dispatch_notifications(sample, cfg, force=True)}

    raise ValueError("Unsupported 'action'.")


class handler(JsonHandler):  # noqa: N801 — name required by the Vercel runtime
    handle_json = staticmethod(handle_incidents)

    def do_GET(self) -> None:  # noqa: N802
        self.send_json(
            200,
            {
                "incidents": incidents.list_incidents(),
                "settings": incidents.get_settings(),
            },
        )
