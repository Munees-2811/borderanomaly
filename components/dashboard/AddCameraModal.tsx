"use client";

import { useEffect, useId, useState, type FormEvent } from "react";

import { Icon } from "@/components/ui/Icon";

type CameraKind = "webcam" | "rtsp";

interface AddCameraModalProps {
  open: boolean;
  defaultGatewayUrl: string;
  onClose: () => void;
  onAddWebcam: (name: string, deviceId?: string) => Promise<void>;
  onAddRtsp: (name: string, rtspUrl: string, gatewayUrl: string) => Promise<void>;
}

export function AddCameraModal({ open, defaultGatewayUrl, onClose, onAddWebcam, onAddRtsp }: AddCameraModalProps) {
  const titleId = useId();
  const [kind, setKind] = useState<CameraKind>("webcam");
  const [name, setName] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [rtspUrl, setRtspUrl] = useState("");
  const [gatewayUrl, setGatewayUrl] = useState(defaultGatewayUrl || "http://127.0.0.1:8001");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (defaultGatewayUrl) setGatewayUrl(defaultGatewayUrl);
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((list) => setDevices(list.filter((d) => d.kind === "videoinput")))
        .catch(() => setDevices([]));
    }
  }, [open, defaultGatewayUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (kind === "webcam") {
        await onAddWebcam(name, deviceId || undefined);
      } else {
        if (!rtspUrl.trim().startsWith("rtsp://") && !rtspUrl.trim().startsWith("rtsps://")) {
          throw new Error("RTSP URL must start with rtsp:// or rtsps://.");
        }
        await onAddRtsp(name || "RTSP Camera", rtspUrl, gatewayUrl);
      }
      setName("");
      setRtspUrl("");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not connect camera.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-xl border border-sentinel-cyan/25 bg-[#0a1120] p-5 text-[#e8eef8] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 id={titleId} className="font-mono text-xs uppercase tracking-[0.14em] text-white">
            Add real-time camera
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md px-2 py-1 font-mono text-xs text-[#7f8fae] hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <div role="tablist" aria-label="Camera source" className="mt-4 grid grid-cols-2 gap-1.5 rounded-lg border border-white/10 bg-[#060a14] p-1">
          {(
            [
              ["webcam", "Webcam / USB"],
              ["rtsp", "RTSP / IP Stream"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={kind === id}
              onClick={() => {
                setKind(id);
                setError(null);
              }}
              className={`rounded-md px-3 py-1.5 font-mono text-xs transition-colors ${
                kind === id ? "bg-sentinel-cyan/15 text-sentinel-cyan" : "text-[#7f8fae] hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 flex flex-col gap-3.5">
          <label className="flex flex-col gap-1.5 text-xs text-[#c5d1e6]">
            <span>Camera label</span>
            <input
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={kind === "webcam" ? "e.g. Gate 01 Webcam" : "e.g. Sector 4 Perimeter"}
              className="h-9 rounded-lg border border-white/10 bg-[#060a14] px-3 text-sm text-white placeholder:text-[#556380] focus:border-sentinel-cyan/60 focus:outline-none"
            />
          </label>

          {kind === "webcam" ? (
            <>
              <label className="flex flex-col gap-1.5 text-xs text-[#c5d1e6]">
                <span>Video input device</span>
                <select
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  className="h-9 rounded-lg border border-white/10 bg-[#060a14] px-3 text-sm text-white focus:border-sentinel-cyan/60 focus:outline-none"
                >
                  <option value="">Default browser camera</option>
                  {devices.map((device, idx) => (
                    <option key={device.deviceId || idx} value={device.deviceId}>
                      {device.label || `Camera ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-[0.72rem] leading-relaxed text-[#7f8fae]">
                Frames are sampled at 10 fps locally in your browser and scored in real time by the PCA + HDBSCAN Web Worker.
              </p>
            </>
          ) : (
            <>
              <label className="flex flex-col gap-1.5 text-xs text-[#c5d1e6]">
                <span>RTSP stream URL</span>
                <input
                  type="text"
                  required
                  value={rtspUrl}
                  onChange={(e) => setRtspUrl(e.target.value)}
                  placeholder="rtsp://user:password@192.168.1.50:554/stream1"
                  className="h-9 rounded-lg border border-white/10 bg-[#060a14] px-3 font-mono text-xs text-white placeholder:text-[#556380] focus:border-sentinel-cyan/60 focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-[#c5d1e6]">
                <span>Camera gateway URL</span>
                <input
                  type="url"
                  required
                  value={gatewayUrl}
                  onChange={(e) => setGatewayUrl(e.target.value)}
                  placeholder="http://127.0.0.1:8001"
                  className="h-9 rounded-lg border border-white/10 bg-[#060a14] px-3 font-mono text-xs text-white placeholder:text-[#556380] focus:border-sentinel-cyan/60 focus:outline-none"
                />
              </label>
              <p className="text-[0.72rem] leading-relaxed text-[#7f8fae]">
                Requires <code className="text-[#c5d1e6]">server/camera_gateway.py</code> running on a host that can reach the RTSP stream.
              </p>
            </>
          )}

          {error ? (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-sentinel-red/40 bg-sentinel-red/10 p-2.5 text-xs text-[#ffc2ce]">
              <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="mt-1 flex justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-white/10 px-3.5 py-2 text-xs text-[#c5d1e6] hover:border-white/25 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg border border-sentinel-cyan/50 bg-sentinel-cyan/15 px-4 py-2 font-mono text-xs font-medium text-sentinel-cyan hover:bg-sentinel-cyan/25 disabled:opacity-50"
            >
              {submitting ? "Connecting…" : "Connect camera"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
