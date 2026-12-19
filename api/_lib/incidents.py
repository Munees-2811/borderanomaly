"""Durable incident storage (SQLite) and webhook/email notification dispatch."""

from __future__ import annotations

import json
import os
import smtplib
import sqlite3
import threading
import urllib.error
import urllib.request
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = ROOT / "data" / "incidents.db"
FALLBACK_DB = Path("/tmp/sentinel_incidents.db")

SEVERITY_ORDER = {"routine": 0, "elevated": 1, "high": 2, "critical": 3}
VALID_STATUSES = {"open", "acknowledged", "assigned", "resolved"}

_DB_LOCK = threading.Lock()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _db_path() -> Path:
    custom = os.environ.get("INCIDENTS_DB_PATH")
    if custom:
        return Path(custom)
    try:
        DEFAULT_DB.parent.mkdir(parents=True, exist_ok=True)
        return DEFAULT_DB
    except OSError:
        return FALLBACK_DB


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _init_db(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS incidents (
            id TEXT PRIMARY KEY,
            camera INTEGER NOT NULL,
            camera_label TEXT NOT NULL,
            started_at TEXT NOT NULL,
            ended_at TEXT,
            peak_z REAL NOT NULL,
            reconstruction_error REAL NOT NULL,
            severity TEXT NOT NULL,
            segments INTEGER NOT NULL,
            thumbnail TEXT,
            status TEXT NOT NULL DEFAULT 'open',
            acknowledged_at TEXT,
            acknowledged_by TEXT,
            assignee TEXT,
            notes TEXT,
            notified_at TEXT,
            notification_status TEXT,
            updated_at TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS notification_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            config_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    conn.commit()


def _default_settings() -> dict[str, Any]:
    return {
        "enabled": bool(os.environ.get("ALERT_WEBHOOK_URL") or os.environ.get("ALERT_EMAIL_TO")),
        "minSeverity": os.environ.get("ALERT_MIN_SEVERITY", "elevated"),
        "webhookUrl": os.environ.get("ALERT_WEBHOOK_URL", ""),
        "emailEnabled": bool(os.environ.get("ALERT_EMAIL_TO")),
        "emailTo": os.environ.get("ALERT_EMAIL_TO", ""),
        "smtpHost": os.environ.get("SMTP_HOST", ""),
        "smtpPort": int(os.environ.get("SMTP_PORT", "587")),
        "smtpUser": os.environ.get("SMTP_USER", ""),
        "smtpFrom": os.environ.get("SMTP_FROM", ""),
    }


def _row_to_incident(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "camera": row["camera"],
        "cameraLabel": row["camera_label"],
        "startedAt": row["started_at"],
        "endedAt": row["ended_at"],
        "peakZ": row["peak_z"],
        "reconstructionError": row["reconstruction_error"],
        "severity": row["severity"],
        "segments": row["segments"],
        "thumbnail": row["thumbnail"],
        "status": row["status"],
        "acknowledgedAt": row["acknowledged_at"],
        "acknowledgedBy": row["acknowledged_by"],
        "assignee": row["assignee"],
        "notes": row["notes"],
        "notifiedAt": row["notified_at"],
        "notificationStatus": row["notification_status"],
    }


def get_settings() -> dict[str, Any]:
    with _DB_LOCK:
        with _connect() as conn:
            _init_db(conn)
            row = conn.execute("SELECT config_json FROM notification_settings WHERE id = 1").fetchone()
            if row is None:
                return _default_settings()
            stored = json.loads(row["config_json"])
            return {**_default_settings(), **stored}


def save_settings(payload: dict[str, Any]) -> dict[str, Any]:
    min_sev = str(payload.get("minSeverity", "elevated"))
    if min_sev not in ("elevated", "high", "critical"):
        raise ValueError("minSeverity must be 'elevated', 'high', or 'critical'.")
    webhook = str(payload.get("webhookUrl", "")).strip()
    if webhook and not webhook.startswith(("http://", "https://")):
        raise ValueError("Webhook URL must start with http:// or https://.")
    try:
        smtp_port = int(payload.get("smtpPort", 587))
    except (TypeError, ValueError) as exc:
        raise ValueError("SMTP port must be a number.") from exc
    if not 1 <= smtp_port <= 65535:
        raise ValueError("SMTP port must be between 1 and 65535.")

    config = {
        "enabled": bool(payload.get("enabled", False)),
        "minSeverity": min_sev,
        "webhookUrl": webhook,
        "emailEnabled": bool(payload.get("emailEnabled", False)),
        "emailTo": str(payload.get("emailTo", "")).strip(),
        "smtpHost": str(payload.get("smtpHost", "")).strip(),
        "smtpPort": smtp_port,
        "smtpUser": str(payload.get("smtpUser", "")).strip(),
        "smtpFrom": str(payload.get("smtpFrom", "")).strip(),
    }
    now = _utc_now()
    with _DB_LOCK:
        with _connect() as conn:
            _init_db(conn)
            conn.execute(
                """
                INSERT INTO notification_settings (id, config_json, updated_at)
                VALUES (1, ?, ?)
                ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at
                """,
                (json.dumps(config), now),
            )
            conn.commit()
    return config


def list_incidents(limit: int = 200) -> list[dict[str, Any]]:
    with _DB_LOCK:
        with _connect() as conn:
            _init_db(conn)
            rows = conn.execute(
                "SELECT * FROM incidents ORDER BY started_at DESC LIMIT ?",
                (max(1, min(limit, 500)),),
            ).fetchall()
            return [_row_to_incident(row) for row in rows]


def _send_webhook(url: str, incident: dict[str, Any]) -> tuple[bool, str]:
    body = json.dumps(
        {
            "event": "border_anomaly_incident",
            "text": (
                f"[{incident['severity'].upper()}] {incident['cameraLabel']} anomaly "
                f"(z={incident['peakZ']:.2f}, status={incident['status']})"
            ),
            "incident": {k: v for k, v in incident.items() if k != "thumbnail"},
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/json", "User-Agent": "SENTINEL-PCA/1.0"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return 200 <= resp.status < 300, f"HTTP {resp.status}"
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        return False, str(exc)


def _send_email(settings: dict[str, Any], incident: dict[str, Any]) -> tuple[bool, str]:
    recipients = [addr.strip() for addr in str(settings.get("emailTo", "")).split(",") if addr.strip()]
    host = str(settings.get("smtpHost") or os.environ.get("SMTP_HOST", "")).strip()
    if not recipients or not host:
        return False, "Missing SMTP host or recipient address."
    port = int(settings.get("smtpPort") or os.environ.get("SMTP_PORT", "587"))
    user = str(settings.get("smtpUser") or os.environ.get("SMTP_USER", "")).strip()
    password = os.environ.get("SMTP_PASS", "")
    sender = str(settings.get("smtpFrom") or user or "sentinel-pca@localhost").strip()

    msg = EmailMessage()
    msg["Subject"] = f"[SENTINEL-PCA {incident['severity'].upper()}] {incident['cameraLabel']} (z={incident['peakZ']:.2f})"
    msg["From"] = sender
    msg["To"] = ", ".join(recipients)
    msg.set_content(
        "\n".join(
            [
                f"Incident ID: {incident['id']}",
                f"Camera: {incident['cameraLabel']}",
                f"Severity: {incident['severity']}",
                f"Peak z-score: {incident['peakZ']:.2f}",
                f"Reconstruction error: {incident['reconstructionError']:.4f}",
                f"Started at: {incident['startedAt']}",
                f"Ended at: {incident['endedAt'] or 'Active'}",
                f"Status: {incident['status']}",
                f"Assignee: {incident['assignee'] or 'Unassigned'}",
            ]
        )
    )
    try:
        with smtplib.SMTP(host, port, timeout=6) as smtp:
            smtp.ehlo()
            if port in (587, 2525):
                smtp.starttls()
                smtp.ehlo()
            if user and password:
                smtp.login(user, password)
            smtp.send_message(msg)
        return True, "sent"
    except Exception as exc:
        return False, str(exc)


def dispatch_notifications(incident: dict[str, Any], settings: dict[str, Any], force: bool = False) -> dict[str, Any]:
    if not force:
        if not settings.get("enabled"):
            return {"sent": False, "status": "skipped", "webhook": None, "email": None}
        min_rank = SEVERITY_ORDER.get(str(settings.get("minSeverity", "elevated")), 1)
        inc_rank = SEVERITY_ORDER.get(str(incident.get("severity", "elevated")), 1)
        if inc_rank < min_rank:
            return {"sent": False, "status": "skipped", "webhook": None, "email": None}

    webhook_res = None
    email_res = None
    attempted = False
    any_ok = False

    webhook_url = str(settings.get("webhookUrl", "")).strip()
    if webhook_url:
        attempted = True
        ok, detail = _send_webhook(webhook_url, incident)
        webhook_res = {"ok": ok, "detail": detail}
        any_ok = any_ok or ok

    if settings.get("emailEnabled") and settings.get("emailTo"):
        attempted = True
        ok, detail = _send_email(settings, incident)
        email_res = {"ok": ok, "detail": detail}
        any_ok = any_ok or ok

    status = "skipped" if not attempted else ("sent" if any_ok else "failed")
    return {"sent": any_ok, "status": status, "webhook": webhook_res, "email": email_res}


def _notify_async(incident_id: str, incident: dict[str, Any], settings: dict[str, Any]) -> None:
    result = dispatch_notifications(incident, settings)
    now = _utc_now()
    with _DB_LOCK:
        with _connect() as conn:
            _init_db(conn)
            conn.execute(
                "UPDATE incidents SET notified_at = ?, notification_status = ?, updated_at = ? WHERE id = ?",
                (now if result["sent"] else None, result["status"], now, incident_id),
            )
            conn.commit()


def upsert_incident(payload: dict[str, Any]) -> dict[str, Any]:
    inc_id = str(payload.get("id", "")).strip()
    if not inc_id:
        raise ValueError("Incident 'id' is required.")
    camera = int(payload.get("camera", 0))
    camera_label = str(payload.get("cameraLabel") or f"CAM {camera + 1:02d}").strip()
    started_at = str(payload.get("startedAt") or _utc_now())
    ended_at = payload.get("endedAt")
    peak_z = float(payload.get("peakZ", 0.0))
    recon = float(payload.get("reconstructionError", 0.0))
    severity = str(payload.get("severity", "elevated"))
    if severity not in SEVERITY_ORDER:
        severity = "elevated"
    segments = int(payload.get("segments", 1))
    thumbnail = payload.get("thumbnail")
    if thumbnail is not None and not isinstance(thumbnail, str):
        thumbnail = None
    now = _utc_now()

    should_notify = False
    with _DB_LOCK:
        with _connect() as conn:
            _init_db(conn)
            existing = conn.execute("SELECT * FROM incidents WHERE id = ?", (inc_id,)).fetchone()
            if existing is None:
                status = str(payload.get("status", "open"))
                if status not in VALID_STATUSES:
                    status = "open"
                conn.execute(
                    """
                    INSERT INTO incidents (
                        id, camera, camera_label, started_at, ended_at, peak_z, reconstruction_error,
                        severity, segments, thumbnail, status, acknowledged_at, acknowledged_by,
                        assignee, notes, notified_at, notification_status, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        inc_id, camera, camera_label, started_at, ended_at, peak_z, recon,
                        severity, segments, thumbnail, status, payload.get("acknowledgedAt"),
                        payload.get("acknowledgedBy"), payload.get("assignee"), payload.get("notes"),
                        None, None, now,
                    ),
                )
                should_notify = True
            else:
                new_peak = max(float(existing["peak_z"]), peak_z)
                new_sev = severity if SEVERITY_ORDER.get(severity, 0) >= SEVERITY_ORDER.get(existing["severity"], 0) else existing["severity"]
                new_thumb = existing["thumbnail"] or thumbnail
                conn.execute(
                    """
                    UPDATE incidents
                    SET ended_at = ?, peak_z = ?, reconstruction_error = ?, severity = ?,
                        segments = ?, thumbnail = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (ended_at, new_peak, recon, new_sev, max(int(existing["segments"]), segments), new_thumb, now, inc_id),
                )
                if existing["notified_at"] is None and existing["notification_status"] is None:
                    should_notify = True
            conn.commit()
            row = conn.execute("SELECT * FROM incidents WHERE id = ?", (inc_id,)).fetchone()
            incident = _row_to_incident(row)

    if should_notify:
        settings = get_settings()
        if settings.get("enabled"):
            threading.Thread(target=_notify_async, args=(inc_id, incident, settings), daemon=True).start()
    return incident


def update_incident_triage(inc_id: str, action: str, payload: dict[str, Any]) -> dict[str, Any]:
    if not inc_id:
        raise ValueError("Incident 'id' is required.")
    now = _utc_now()
    with _DB_LOCK:
        with _connect() as conn:
            _init_db(conn)
            existing = conn.execute("SELECT * FROM incidents WHERE id = ?", (inc_id,)).fetchone()
            if existing is None:
                raise ValueError(f"Incident '{inc_id}' not found.")

            if action == "acknowledge":
                by = str(payload.get("acknowledgedBy") or "Operator").strip()[:64]
                next_status = existing["status"] if existing["status"] in ("assigned", "resolved") else "acknowledged"
                conn.execute(
                    "UPDATE incidents SET status = ?, acknowledged_at = ?, acknowledged_by = ?, updated_at = ? WHERE id = ?",
                    (next_status, existing["acknowledged_at"] or now, by, now, inc_id),
                )
            elif action == "assign":
                assignee = str(payload.get("assignee") or "").strip()[:64] or None
                next_status = "assigned" if assignee else ("acknowledged" if existing["acknowledged_at"] else "open")
                if existing["status"] == "resolved":
                    next_status = "resolved"
                conn.execute(
                    "UPDATE incidents SET assignee = ?, status = ?, updated_at = ? WHERE id = ?",
                    (assignee, next_status, now, inc_id),
                )
            elif action == "resolve":
                notes = payload.get("notes")
                conn.execute(
                    "UPDATE incidents SET status = 'resolved', notes = COALESCE(?, notes), updated_at = ? WHERE id = ?",
                    (str(notes).strip()[:500] if notes is not None else None, now, inc_id),
                )
            elif action == "reopen":
                next_status = "assigned" if existing["assignee"] else ("acknowledged" if existing["acknowledged_at"] else "open")
                conn.execute(
                    "UPDATE incidents SET status = ?, updated_at = ? WHERE id = ?",
                    (next_status, now, inc_id),
                )
            else:
                raise ValueError(f"Unsupported incident action '{action}'.")
            conn.commit()
            row = conn.execute("SELECT * FROM incidents WHERE id = ?", (inc_id,)).fetchone()
            return _row_to_incident(row)
