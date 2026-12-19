"""Shared JSON request handling for the Vercel Python functions."""

from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler
from typing import Any, Callable

from .codec import PayloadError
from .dataset import DatasetError

MAX_BODY_BYTES = 4 * 1024 * 1024


class JsonHandler(BaseHTTPRequestHandler):
    """Base handler: subclasses implement `handle_json(body) -> dict`."""

    handle_json: Callable[[dict[str, Any]], dict[str, Any]]

    def send_json(self, status: int, payload: dict[str, Any]) -> None:
        data = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:  # noqa: N802
        self.send_json(200, {"status": "ok"})

    def do_POST(self) -> None:  # noqa: N802
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0:
            self.send_json(400, {"error": "Request body is empty."})
            return
        if length > MAX_BODY_BYTES:
            self.send_json(413, {"error": "Request body exceeds 4 MB. Use shorter clips or a lower sampling rate."})
            return
        try:
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise ValueError("Request body must be a JSON object.")
            self.send_json(200, type(self).handle_json(body))
        except (PayloadError, DatasetError, ValueError) as exc:
            self.send_json(400, {"error": str(exc)})
        except Exception:  # pragma: no cover — defensive boundary for the serverless runtime
            self.send_json(500, {"error": "Analysis failed unexpectedly. Please try again."})

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return
