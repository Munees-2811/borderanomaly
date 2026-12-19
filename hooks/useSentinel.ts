"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PED2_CATALOG } from "@/lib/dataset";
import {
  CAMERA_GATEWAY_URL,
  parseGatewayCamera,
  parseGatewayCameras,
  type BehaviorEvent,
  type CameraZone,
  type TrackedPerson,
} from "@/lib/cameraGateway";
import type { MotionBox } from "@/lib/engine/motionBoxes";
import { severityOf, type SegmentScore, type Severity } from "@/lib/engine/pcaEngine";
import type { EngineRequest, EngineResponse } from "@/lib/engine/protocol";
import { REMOTE_API_URL, RemoteScorer } from "@/lib/engine/remote";
import { loadWeights, type PcaWeightsJson } from "@/lib/engine/weights";

export const SLOT_COUNT = 4;
const HISTORY_SECONDS = 60;
const MAX_LIVE_POINTS = 160;
const MAX_ALERTS = 200;
const INCIDENTS_STORAGE_KEY = "sentinel_incidents_v1";
const SETTINGS_STORAGE_KEY = "sentinel_notification_settings_v1";
/** Consecutive routine segments needed to close an alert (0.6 s at stride 2 / 10 fps). */
const CLEAR_AFTER = 3;
const PUBLISH_INTERVAL_MS = 200;
const SYNC_THROTTLE_MS = 2000;

export interface CameraInfo {
  index: number;
  label: string;
  clipId: string;
  video: string;
  poster: string;
  source: "ped2" | "rtsp" | "webcam";
  gatewayId?: string;
  streamUrl?: string;
  connected?: boolean;
  mediaStream?: MediaStream;
  removable?: boolean;
  people?: TrackedPerson[];
  behaviorEvents?: BehaviorEvent[];
  zones?: CameraZone[];
}

export type FeedMode = "demo" | "live" | "offline";

export interface CameraLive {
  z: number | null;
  label: number | null;
  reconstructionError: number | null;
  anomalous: boolean;
  segments: number;
}

export interface ScorePoint {
  t: number; // ms since engine start
  z: number;
  reconstructionError: number;
  anomalous: boolean;
}

export interface LivePoint {
  pc: [number, number, number];
  anomalous: boolean;
  nearestCluster: number;
  camera: number;
  t: number;
}

export type IncidentStatus = "open" | "acknowledged" | "assigned" | "resolved";

export interface NotificationSettings {
  enabled: boolean;
  minSeverity: "elevated" | "high" | "critical";
  webhookUrl: string;
  emailEnabled: boolean;
  emailTo: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpFrom: string;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: false,
  minSeverity: "elevated",
  webhookUrl: "",
  emailEnabled: false,
  emailTo: "",
  smtpHost: "",
  smtpPort: 587,
  smtpUser: "",
  smtpFrom: "",
};

export interface AlertEntry {
  id: string;
  camera: number;
  cameraLabel: string;
  startedAt: Date;
  endedAt: Date | null;
  peakZ: number;
  reconstructionError: number;
  severity: Severity;
  segments: number;
  thumbnail: string | null;
  status: IncidentStatus;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  assignee: string | null;
  notes: string | null;
  notifiedAt: string | null;
  notificationStatus: "pending" | "sent" | "failed" | "skipped" | null;
}

interface SerializedAlert extends Omit<AlertEntry, "startedAt" | "endedAt"> {
  startedAt: string;
  endedAt: string | null;
}

function serializeAlert(alert: AlertEntry): SerializedAlert {
  return {
    ...alert,
    startedAt: alert.startedAt.toISOString(),
    endedAt: alert.endedAt ? alert.endedAt.toISOString() : null,
  };
}

function deserializeAlert(raw: SerializedAlert): AlertEntry {
  return {
    ...raw,
    startedAt: new Date(raw.startedAt),
    endedAt: raw.endedAt ? new Date(raw.endedAt) : null,
    status: raw.status ?? "open",
    acknowledgedAt: raw.acknowledgedAt ?? null,
    acknowledgedBy: raw.acknowledgedBy ?? null,
    assignee: raw.assignee ?? null,
    notes: raw.notes ?? null,
    notifiedAt: raw.notifiedAt ?? null,
    notificationStatus: raw.notificationStatus ?? null,
  };
}

function loadLocalAlerts(): AlertEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(INCIDENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SerializedAlert[];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_ALERTS).map(deserializeAlert) : [];
  } catch {
    return [];
  }
}

function saveLocalAlerts(alerts: AlertEntry[]): void {
  if (typeof window === "undefined") return;
  const serialized = alerts.slice(0, MAX_ALERTS).map((alert, idx) => {
    const item = serializeAlert(alert);
    if (idx >= 30) item.thumbnail = null;
    return item;
  });
  try {
    window.localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(serialized));
  } catch {
    try {
      const compact = serialized.map((item) => ({ ...item, thumbnail: null }));
      window.localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors.
    }
  }
}

function loadLocalSettings(): NotificationSettings {
  if (typeof window === "undefined") return DEFAULT_NOTIFICATION_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_SETTINGS;
    return { ...DEFAULT_NOTIFICATION_SETTINGS, ...(JSON.parse(raw) as Partial<NotificationSettings>) };
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
}

export type EngineStatus = "loading" | "ready" | "error";
export type EngineMode = "browser" | "remote";

type BoxListener = (boxes: MotionBox[]) => void;
type SnapshotProvider = () => string | null;

export const CAMERAS: readonly CameraInfo[] = PED2_CATALOG.clips.map((clip, index) => ({
  index,
  label: `CAM ${String(index + 1).padStart(2, "0")}`,
  clipId: clip.id,
  video: clip.video,
  poster: clip.poster,
  source: "ped2",
}));

interface Store {
  live: Map<number, CameraLive>;
  history: Map<number, ScorePoint[]>;
  points: LivePoint[];
  alerts: AlertEntry[];
  openAlert: Map<number, { alert: AlertEntry; routineRun: number }>;
  nextAlertId: number;
  dirty: boolean;
}

function emptyLive(): CameraLive {
  return { z: null, label: null, reconstructionError: null, anomalous: false, segments: 0 };
}

export function useSentinel() {
  const [status, setStatus] = useState<EngineStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [weights, setWeights] = useState<PcaWeightsJson | null>(null);
  const [slots, setSlots] = useState<number[]>([0, 1, 2, 3]);
  const [cameras, setCameras] = useState<readonly CameraInfo[]>(CAMERAS);
  const [gatewayUrl, setGatewayUrl] = useState(CAMERA_GATEWAY_URL);
  const [feedMode, setFeedMode] = useState<FeedMode>("demo");
  const [focusedSlot, setFocusedSlot] = useState(0);
  const [engineMode, setEngineMode] = useState<EngineMode>("browser");
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(DEFAULT_NOTIFICATION_SETTINGS);
  const [version, setVersion] = useState(0);

  const workerRef = useRef<Worker | null>(null);
  const remoteRef = useRef<RemoteScorer | null>(null);
  const nextCameraIndex = useRef(CAMERAS.length);
  const activeStreams = useRef<Set<MediaStream>>(new Set());
  const camerasRef = useRef<readonly CameraInfo[]>(cameras);
  const lastSyncRef = useRef(new Map<string, number>());
  const startRef = useRef(0);
  const boxListeners = useRef(new Map<number, BoxListener>());
  const snapshotProviders = useRef(new Map<number, SnapshotProvider>());
  const store = useRef<Store>({
    live: new Map(),
    history: new Map(),
    points: [],
    alerts: [],
    openAlert: new Map(),
    nextAlertId: 1,
    dirty: false,
  });

  useEffect(() => {
    camerasRef.current = cameras;
  }, [cameras]);

  const syncIncidentToServer = useCallback((alert: AlertEntry) => {
    fetch("/api/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "upsert", incident: serializeAlert(alert) }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { incident?: SerializedAlert };
        if (!data.incident) return;
        const target = store.current.alerts.find((a) => a.id === alert.id);
        if (target) {
          target.notifiedAt = data.incident.notifiedAt ?? target.notifiedAt;
          target.notificationStatus = data.incident.notificationStatus ?? target.notificationStatus;
          saveLocalAlerts(store.current.alerts);
          store.current.dirty = true;
        }
      })
      .catch(() => {});
  }, []);

  // Load durable incidents & notification settings from localStorage + /api/incidents on mount.
  useEffect(() => {
    const localAlerts = loadLocalAlerts().map((a) => (a.endedAt === null ? { ...a, endedAt: a.startedAt } : a));
    if (localAlerts.length > 0) {
      store.current.alerts = localAlerts;
      store.current.dirty = true;
    }
    setNotificationSettings(loadLocalSettings());

    let cancelled = false;
    fetch("/api/incidents", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { incidents?: SerializedAlert[]; settings?: NotificationSettings };
        if (cancelled) return;
        if (Array.isArray(data.incidents) && data.incidents.length > 0) {
          const byId = new Map<string, AlertEntry>();
          for (const item of data.incidents) {
            const parsed = deserializeAlert(item);
            byId.set(parsed.id, parsed);
          }
          for (const local of store.current.alerts) {
            if (!byId.has(local.id)) byId.set(local.id, local);
          }
          store.current.alerts = Array.from(byId.values())
            .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
            .slice(0, MAX_ALERTS);
          saveLocalAlerts(store.current.alerts);
          store.current.dirty = true;
        }
        if (data.settings) {
          setNotificationSettings(data.settings);
          try {
            window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(data.settings));
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const threshold = weights?.calibration.zThreshold ?? 3;

  const applyScore = useCallback(
    (camera: number, score: SegmentScore) => {
      const s = store.current;
      const now = performance.now() - startRef.current;
      const anomalous = score.label === -1;

      const live = s.live.get(camera) ?? emptyLive();
      s.live.set(camera, {
        z: score.z,
        label: score.label,
        reconstructionError: score.reconstructionError,
        anomalous,
        segments: live.segments + 1,
      });

      const history = s.history.get(camera) ?? [];
      history.push({ t: now, z: score.z, reconstructionError: score.reconstructionError, anomalous });
      while (history.length && history[0]!.t < now - HISTORY_SECONDS * 1000) history.shift();
      s.history.set(camera, history);

      s.points.push({ pc: score.pc, anomalous, nearestCluster: score.nearestCluster, camera, t: now });
      if (s.points.length > MAX_LIVE_POINTS) s.points.splice(0, s.points.length - MAX_LIVE_POINTS);

      const open = s.openAlert.get(camera);
      if (anomalous) {
        if (open) {
          open.routineRun = 0;
          open.alert.segments += 1;
          if (score.z > open.alert.peakZ) {
            open.alert.peakZ = score.z;
            open.alert.reconstructionError = score.reconstructionError;
            open.alert.severity = severityOf(score.z, threshold);
            saveLocalAlerts(s.alerts);
            const nowMs = Date.now();
            const last = lastSyncRef.current.get(open.alert.id) ?? 0;
            if (nowMs - last >= SYNC_THROTTLE_MS) {
              lastSyncRef.current.set(open.alert.id, nowMs);
              syncIncidentToServer(open.alert);
            }
          }
        } else {
          const cameraLabel = camerasRef.current.find((c) => c.index === camera)?.label ?? `CAM ${String(camera + 1).padStart(2, "0")}`;
          const alert: AlertEntry = {
            id: `inc_${Date.now()}_${s.nextAlertId++}`,
            camera,
            cameraLabel,
            startedAt: new Date(),
            endedAt: null,
            peakZ: score.z,
            reconstructionError: score.reconstructionError,
            severity: severityOf(score.z, threshold),
            segments: 1,
            thumbnail: snapshotProviders.current.get(camera)?.() ?? null,
            status: "open",
            acknowledgedAt: null,
            acknowledgedBy: null,
            assignee: null,
            notes: null,
            notifiedAt: null,
            notificationStatus: null,
          };
          s.openAlert.set(camera, { alert, routineRun: 0 });
          s.alerts.unshift(alert);
          if (s.alerts.length > MAX_ALERTS) s.alerts.length = MAX_ALERTS;
          saveLocalAlerts(s.alerts);
          lastSyncRef.current.set(alert.id, Date.now());
          syncIncidentToServer(alert);
        }
      } else if (open) {
        open.routineRun += 1;
        if (open.routineRun >= CLEAR_AFTER) {
          open.alert.endedAt = new Date();
          s.openAlert.delete(camera);
          saveLocalAlerts(s.alerts);
          syncIncidentToServer(open.alert);
        }
      }
      s.dirty = true;
    },
    [threshold, syncIncidentToServer],
  );

  const applyScoreRef = useRef(applyScore);
  useEffect(() => {
    applyScoreRef.current = applyScore;
  }, [applyScore]);

  // Engine bootstrap: weights → worker → optional remote backend.
  useEffect(() => {
    let cancelled = false;
    startRef.current = performance.now();
    const worker = new Worker(new URL("../lib/engine/engine.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;

    if (CAMERA_GATEWAY_URL) {
      fetch(`${CAMERA_GATEWAY_URL}/cameras`, { cache: "no-store", signal: AbortSignal.timeout(5000) })
        .then(async (response) => {
          if (!response.ok) throw new Error(`Camera gateway returned HTTP ${response.status}.`);
          const rows = parseGatewayCameras(await response.json());
          if (!rows.length) throw new Error("The camera gateway has no cameras configured.");
          if (cancelled) return;
          const liveCameras: CameraInfo[] = rows.map((camera, index) => ({
            index,
            label: camera.name,
            clipId: "LIVE RTSP",
            video: "",
            poster: "",
            source: "rtsp",
            gatewayId: camera.id,
            streamUrl: new URL(camera.streamUrl, CAMERA_GATEWAY_URL).href,
            connected: camera.connected,
            people: camera.people,
            behaviorEvents: camera.events,
            zones: camera.zones,
          }));
          for (const camera of CAMERAS) worker.postMessage({ type: "reset", camera: camera.index } satisfies EngineRequest);
          store.current.live.clear();
          store.current.history.clear();
          store.current.points.length = 0;
          store.current.alerts.length = 0;
          store.current.openAlert.clear();
          store.current.nextAlertId = 1;
          store.current.dirty = true;
          nextCameraIndex.current = Math.max(nextCameraIndex.current, liveCameras.length);
          setCameras(liveCameras);
          setSlots(Array.from({ length: Math.min(SLOT_COUNT, liveCameras.length) }, (_, index) => index));
          setFocusedSlot(0);
          setFeedMode("live");
        })
        .catch(() => {
          if (!cancelled) setFeedMode("offline");
        });
    }

    worker.onmessage = (event: MessageEvent<EngineResponse>) => {
      const message = event.data;
      if (message.type === "ready") {
        setStatus("ready");
      } else if (message.type === "error") {
        setError(message.message);
      } else if (message.type === "boxes") {
        boxListeners.current.get(message.camera)?.(message.boxes);
      } else if (message.type === "segment") {
        const remote = remoteRef.current;
        if (remote?.isOnline && message.features) {
          void remote.score(message.features).then((result) => {
            applyScoreRef.current(
              message.camera,
              result
                ? { pc: result.pc, z: result.z, label: result.label, nearestCluster: Math.max(result.label, 0), reconstructionError: result.reconstructionError }
                : message.score,
            );
          });
        } else {
          applyScoreRef.current(message.camera, message.score);
        }
      }
    };
    worker.onerror = () => {
      setStatus("error");
      setError("The analysis engine could not start in this browser.");
    };

    loadWeights()
      .then((json) => {
        if (cancelled) return;
        setWeights(json);
        worker.postMessage({ type: "init", weights: json } satisfies EngineRequest);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setStatus("error");
        setError(cause instanceof Error ? cause.message : "Could not load the PCA model.");
      });

    if (REMOTE_API_URL) {
      const remote = new RemoteScorer(REMOTE_API_URL, (online) => setEngineMode(online ? "remote" : "browser"));
      remoteRef.current = remote;
      remote.start();
    }

    return () => {
      cancelled = true;
      worker.terminate();
      workerRef.current = null;
      remoteRef.current?.stop();
      remoteRef.current = null;
      for (const stream of activeStreams.current) {
        for (const track of stream.getTracks()) track.stop();
      }
      activeStreams.current.clear();
    };
  }, []);

  // Refresh capture health so a broken RTSP source stops contributing stale repeated frames.
  useEffect(() => {
    if (feedMode !== "live" || !gatewayUrl) return;
    let cancelled = false;
    const refresh = async () => {
      try {
        const response = await fetch(`${gatewayUrl}/cameras`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
        if (!response.ok) throw new Error("Camera gateway unavailable");
        const rows = parseGatewayCameras(await response.json());
        if (cancelled) return;
        const connected = new Map(rows.map((camera) => [camera.id, camera.connected]));
        setCameras((current) => current.map((camera) => {
          if (camera.source !== "rtsp") return camera;
          const updated = rows.find((row) => row.id === camera.gatewayId);
          return {
            ...camera,
            connected: connected.get(camera.gatewayId ?? "") ?? false,
            people: updated?.people ?? [],
            behaviorEvents: updated?.events ?? [],
            zones: updated?.zones ?? [],
          };
        }));
      } catch {
        if (cancelled) return;
        setCameras((current) => current.map((camera) => camera.source === "rtsp" ? { ...camera, connected: false, people: [] } : camera));
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [feedMode, gatewayUrl]);

  // Publish the mutable store to React at a bounded rate.
  useEffect(() => {
    const timer = setInterval(() => {
      if (store.current.dirty) {
        store.current.dirty = false;
        setVersion((v) => v + 1);
      }
    }, PUBLISH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  const postFrame = useCallback((camera: number, frameIndex: number, mediaTime: number, pixels: Float32Array) => {
    const worker = workerRef.current;
    if (!worker) return;
    const message: EngineRequest = {
      type: "frame",
      camera,
      frameIndex,
      mediaTime,
      pixels,
      wantFeatures: Boolean(remoteRef.current?.isOnline),
    };
    worker.postMessage(message, [pixels.buffer]);
  }, []);

  const resetCamera = useCallback((camera: number) => {
    workerRef.current?.postMessage({ type: "reset", camera } satisfies EngineRequest);
    const s = store.current;
    s.live.set(camera, emptyLive());
    const open = s.openAlert.get(camera);
    if (open) {
      open.alert.endedAt = new Date();
      s.openAlert.delete(camera);
    }
    s.dirty = true;
  }, []);

  const registerBoxListener = useCallback((camera: number, listener: BoxListener | null) => {
    if (listener) boxListeners.current.set(camera, listener);
    else boxListeners.current.delete(camera);
  }, []);

  const registerSnapshot = useCallback((camera: number, provider: SnapshotProvider | null) => {
    if (provider) snapshotProviders.current.set(camera, provider);
    else snapshotProviders.current.delete(camera);
  }, []);

  /** Put a camera into a grid slot (swapping if it is already shown elsewhere). */
  const showCamera = useCallback(
    (camera: number, slot?: number) => {
      const target = slot ?? focusedSlot;
      const existing = slots.indexOf(camera);
      if (existing !== target) {
        const next = [...slots];
        const displaced = next[target]!;
        if (existing >= 0) next[existing] = displaced;
        else resetCamera(displaced);
        next[target] = camera;
        setSlots(next);
      }
      setFocusedSlot(target);
    },
    [focusedSlot, slots, resetCamera],
  );

  const addWebcamCamera = useCallback(
    async (name: string, deviceId?: string) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("This browser does not support camera capture (getUserMedia).");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 640 }, height: { ideal: 480 } } : { width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      activeStreams.current.add(stream);
      const index = nextCameraIndex.current++;
      const label = name.trim() || `LIVE CAM ${String(index + 1).padStart(2, "0")}`;
      const added: CameraInfo = {
        index,
        label,
        clipId: "WEBCAM LIVE",
        video: "",
        poster: "",
        source: "webcam",
        connected: true,
        mediaStream: stream,
        removable: true,
      };
      setCameras((current) => [...current, added]);
      setSlots((current) => {
        if (current.length < SLOT_COUNT) return [...current, index];
        const next = [...current];
        const displaced = next[focusedSlot];
        if (displaced !== undefined) resetCamera(displaced);
        next[focusedSlot] = index;
        return next;
      });
      setFeedMode("live");
    },
    [focusedSlot, resetCamera],
  );

  const addRtspCamera = useCallback(
    async (name: string, rtspUrl: string, targetGatewayUrl: string) => {
      const base = targetGatewayUrl.trim().replace(/\/+$/, "");
      if (!base) throw new Error("Enter the camera gateway URL (e.g. http://127.0.0.1:8001).");
      const response = await fetch(`${base}/cameras`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), rtspUrl: rtspUrl.trim() }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { detail?: string } | null;
        throw new Error(body?.detail ?? `Camera gateway returned HTTP ${response.status}.`);
      }
      const payload = (await response.json()) as { camera?: unknown };
      const parsed = parseGatewayCamera(payload.camera);
      const index = nextCameraIndex.current++;
      const added: CameraInfo = {
        index,
        label: parsed.name,
        clipId: "LIVE RTSP",
        video: "",
        poster: "",
        source: "rtsp",
        gatewayId: parsed.id,
        streamUrl: new URL(parsed.streamUrl, base).href,
        connected: parsed.connected,
        people: parsed.people,
        behaviorEvents: parsed.events,
        zones: parsed.zones,
        removable: true,
      };
      setGatewayUrl(base);
      setFeedMode("live");
      setCameras((current) => [...current, added]);
      setSlots((current) => {
        if (current.length < SLOT_COUNT) return [...current, index];
        const next = [...current];
        const displaced = next[focusedSlot];
        if (displaced !== undefined) resetCamera(displaced);
        next[focusedSlot] = index;
        return next;
      });
    },
    [focusedSlot, resetCamera],
  );

  const removeCamera = useCallback(
    async (cameraIndex: number) => {
      const target = cameras.find((c) => c.index === cameraIndex);
      if (!target || !target.removable) return;
      if (target.source === "webcam" && target.mediaStream) {
        for (const track of target.mediaStream.getTracks()) track.stop();
        activeStreams.current.delete(target.mediaStream);
      } else if (target.source === "rtsp" && target.gatewayId && gatewayUrl) {
        await fetch(`${gatewayUrl}/cameras/${encodeURIComponent(target.gatewayId)}`, {
          method: "DELETE",
          signal: AbortSignal.timeout(5000),
        }).catch(() => {});
      }
      resetCamera(cameraIndex);
      const remaining = cameras.filter((c) => c.index !== cameraIndex);
      setCameras(remaining);
      setSlots((current) => {
        const filtered = current.filter((id) => id !== cameraIndex);
        const replacement = remaining.find((c) => !filtered.includes(c.index));
        if (replacement && filtered.length < SLOT_COUNT) filtered.push(replacement.index);
        return filtered;
      });
      setFocusedSlot((slot) => Math.max(0, Math.min(slot, Math.max(0, remaining.length - 1))));
    },
    [cameras, gatewayUrl, resetCamera],
  );

  const updateIncidentTriage = useCallback(
    async (id: string, action: "acknowledge" | "assign" | "resolve" | "reopen", extra: Record<string, unknown> = {}) => {
      const target = store.current.alerts.find((a) => a.id === id);
      if (target) {
        const nowIso = new Date().toISOString();
        if (action === "acknowledge") {
          target.acknowledgedAt = target.acknowledgedAt ?? nowIso;
          target.acknowledgedBy = String(extra.acknowledgedBy ?? "Operator");
          if (target.status === "open") target.status = "acknowledged";
        } else if (action === "assign") {
          const assignee = String(extra.assignee ?? "").trim() || null;
          target.assignee = assignee;
          if (target.status !== "resolved") {
            target.status = assignee ? "assigned" : target.acknowledgedAt ? "acknowledged" : "open";
          }
        } else if (action === "resolve") {
          target.status = "resolved";
          if (typeof extra.notes === "string") target.notes = extra.notes;
        } else if (action === "reopen") {
          target.status = target.assignee ? "assigned" : target.acknowledgedAt ? "acknowledged" : "open";
        }
        saveLocalAlerts(store.current.alerts);
        store.current.dirty = true;
        setVersion((v) => v + 1);
      }

      await fetch("/api/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id, ...extra }),
      }).catch(() => {});
    },
    [],
  );

  const acknowledgeIncident = useCallback(
    (id: string, acknowledgedBy = "Operator") => updateIncidentTriage(id, "acknowledge", { acknowledgedBy }),
    [updateIncidentTriage],
  );

  const assignIncident = useCallback(
    (id: string, assignee: string) => updateIncidentTriage(id, "assign", { assignee }),
    [updateIncidentTriage],
  );

  const resolveIncident = useCallback(
    (id: string, notes?: string) => updateIncidentTriage(id, "resolve", notes !== undefined ? { notes } : {}),
    [updateIncidentTriage],
  );

  const reopenIncident = useCallback(
    (id: string) => updateIncidentTriage(id, "reopen"),
    [updateIncidentTriage],
  );

  const saveNotificationSettings = useCallback(async (settings: NotificationSettings) => {
    setNotificationSettings(settings);
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
    const res = await fetch("/api/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_settings", settings }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? `Could not save notification settings (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as { settings?: NotificationSettings };
    if (data.settings) setNotificationSettings(data.settings);
  }, []);

  const sendTestNotification = useCallback(async (settings: NotificationSettings) => {
    const res = await fetch("/api/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "test_notification", settings }),
    });
    const data = (await res.json().catch(() => null)) as {
      error?: string;
      delivery?: {
        sent: boolean;
        status: string;
        webhook: { ok: boolean; detail: string } | null;
        email: { ok: boolean; detail: string } | null;
      };
    } | null;
    if (!res.ok) throw new Error(data?.error ?? `Test notification failed (HTTP ${res.status}).`);
    if (!data?.delivery) throw new Error("No delivery response from notification service.");
    return data.delivery;
  }, []);

  const snapshot = useMemo(() => {
    void version;
    const s = store.current;
    return {
      live: new Map(s.live),
      history: new Map([...s.history].map(([camera, points]) => [camera, [...points]])),
      points: [...s.points],
      alerts: s.alerts.map((alert) => ({ ...alert })),
      activeAlertCameras: new Set(s.openAlert.keys()),
      now: performance.now() - startRef.current,
    };
  }, [version]);

  return {
    status,
    error,
    weights,
    threshold,
    engineMode,
    cameras,
    feedMode,
    gatewayUrl,
    notificationSettings,
    slots,
    focusedSlot,
    setFocusedSlot,
    showCamera,
    addWebcamCamera,
    addRtspCamera,
    removeCamera,
    acknowledgeIncident,
    assignIncident,
    resolveIncident,
    reopenIncident,
    saveNotificationSettings,
    sendTestNotification,
    postFrame,
    resetCamera,
    registerBoxListener,
    registerSnapshot,
    ...snapshot,
  };
}

export type SentinelState = ReturnType<typeof useSentinel>;
