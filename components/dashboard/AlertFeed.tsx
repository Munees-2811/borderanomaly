"use client";

import { useState } from "react";

import type { AlertEntry, CameraInfo, IncidentStatus } from "@/hooks/useSentinel";
import { formatUtc } from "@/hooks/useUtcClock";
import type { Severity } from "@/lib/engine/pcaEngine";

const SEVERITY: Record<Severity, { label: string; color: string; fraction: number }> = {
  routine: { label: "Routine", color: "#00f0ff", fraction: 0.15 },
  elevated: { label: "Elevated", color: "#f5c542", fraction: 0.45 },
  high: { label: "High", color: "#ff8a3d", fraction: 0.7 },
  critical: { label: "Critical", color: "#ff2a54", fraction: 0.95 },
};

const STATUS_BADGE: Record<IncidentStatus, { label: string; cls: string }> = {
  open: { label: "Open", cls: "border-sentinel-red/40 bg-sentinel-red/15 text-[#ffc2ce]" },
  acknowledged: { label: "Ack", cls: "border-amber-300/40 bg-amber-300/10 text-amber-200" },
  assigned: { label: "Assigned", cls: "border-sentinel-cyan/40 bg-sentinel-cyan/10 text-sentinel-cyan" },
  resolved: { label: "Resolved", cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" },
};

const ASSIGNEES = ["Operator 1", "Perimeter Team", "Supervisor", "Night Watch"] as const;

function SeverityGauge({ severity }: { severity: Severity }) {
  const { color, fraction, label } = SEVERITY[severity];
  const angle = Math.PI * (1 - fraction);
  const r = 18;
  const nx = 24 + Math.cos(angle) * (r - 4);
  const ny = 24 - Math.sin(angle) * (r - 4);
  const arcEnd = { x: 24 + Math.cos(angle) * r, y: 24 - Math.sin(angle) * r };
  return (
    <div className="flex w-14 shrink-0 flex-col items-center">
      <svg viewBox="0 0 48 30" className="w-12" aria-hidden="true">
        <path d="M6,24 A18,18 0 0,1 42,24" fill="none" stroke="#24304d" strokeWidth="4" strokeLinecap="round" />
        <path d={`M6,24 A18,18 0 0,1 ${arcEnd.x.toFixed(2)},${arcEnd.y.toFixed(2)}`} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" />
        <line x1="24" y1="24" x2={nx} y2={ny} stroke="#e8eef8" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="24" cy="24" r="2.2" fill="#e8eef8" />
      </svg>
      <span className="font-mono text-[0.58rem] uppercase tracking-wider" style={{ color }}>
        {label}
      </span>
    </div>
  );
}

interface AlertFeedProps {
  alerts: AlertEntry[];
  cameras: readonly CameraInfo[];
  onSelect: (camera: number) => void;
  onAcknowledge: (id: string) => void;
  onAssign: (id: string, assignee: string) => void;
  onResolve: (id: string) => void;
  onReopen: (id: string) => void;
}

type FilterTab = "all" | "open" | "assigned" | "resolved";

export function AlertFeed({ alerts, cameras, onSelect, onAcknowledge, onAssign, onResolve, onReopen }: AlertFeedProps) {
  const [filter, setFilter] = useState<FilterTab>("all");
  const latest = alerts[0];
  const filtered = alerts.filter((alert) => {
    if (filter === "open") return alert.status === "open" || alert.status === "acknowledged";
    if (filter === "assigned") return alert.status === "assigned";
    if (filter === "resolved") return alert.status === "resolved";
    return true;
  });

  return (
    <div className="flex h-full flex-col">
      <p className="sr-only" aria-live="polite">
        {latest ? `Alert on ${latest.cameraLabel || cameras.find((c) => c.index === latest.camera)?.label || "camera"}, severity ${SEVERITY[latest.severity].label}` : ""}
      </p>
      <div className="flex items-center gap-1 border-b border-white/[0.06] px-3 py-2 font-mono text-[0.62rem]">
        {(
          [
            ["all", `All (${alerts.length})`],
            ["open", "Open"],
            ["assigned", "Assigned"],
            ["resolved", "Resolved"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`rounded px-2 py-0.5 transition-colors ${
              filter === id ? "bg-sentinel-cyan/15 text-sentinel-cyan" : "text-[#7f8fae] hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {filtered.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <span className="size-2.5 rounded-full bg-sentinel-cyan motion-safe:animate-pulse" aria-hidden="true" />
          <p className="text-sm text-[#c5d1e6]">{alerts.length === 0 ? "No anomalies yet" : "No incidents in this filter"}</p>
          <p className="text-xs text-[#7f8fae]">
            {alerts.length === 0
              ? "Every analysed segment is inside a routine HDBSCAN cluster."
              : "Switch tabs above to inspect other incidents."}
          </p>
        </div>
      ) : (
        <ol className="flex max-h-[30rem] flex-col gap-2 overflow-y-auto p-3 xl:max-h-none xl:flex-1">
          {filtered.map((alert) => {
            const camera = cameras.find((c) => c.index === alert.camera);
            const label = alert.cameraLabel || camera?.label || `CAM ${alert.camera + 1}`;
            const active = alert.endedAt === null;
            const badge = STATUS_BADGE[alert.status];
            return (
              <li
                key={alert.id}
                className={`rounded-lg border transition-colors ${
                  active ? "border-sentinel-red/60 bg-sentinel-red/[0.08]" : "border-white/[0.07] bg-white/[0.02]"
                }`}
                style={{ borderLeftWidth: 3, borderLeftColor: SEVERITY[alert.severity].color }}
              >
                <button
                  type="button"
                  onClick={() => onSelect(alert.camera)}
                  className="flex w-full items-center gap-3 p-2.5 text-left hover:bg-white/[0.02]"
                  aria-label={`${label} anomaly at ${formatUtc(alert.startedAt)}, outlier score ${alert.peakZ.toFixed(2)}${active ? ", active" : ""}`}
                >
                  <SeverityGauge severity={alert.severity} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5 font-mono text-[0.72rem] text-white">
                      <span>{label}</span>
                      {active ? (
                        <span className="rounded bg-sentinel-red px-1 text-[0.58rem] font-semibold uppercase tracking-wider text-white">Live</span>
                      ) : null}
                      <span className={`rounded border px-1.5 py-px text-[0.56rem] uppercase ${badge.cls}`}>{badge.label}</span>
                      {alert.notificationStatus === "sent" ? (
                        <span className="rounded border border-sentinel-cyan/30 px-1 py-px text-[0.54rem] text-sentinel-cyan">Notified</span>
                      ) : alert.notificationStatus === "failed" ? (
                        <span className="rounded border border-sentinel-red/40 px-1 py-px text-[0.54rem] text-[#ffc2ce]">Notify err</span>
                      ) : null}
                    </span>
                    <span className="block font-mono text-[0.64rem] tabular-nums text-[#9fb0cf]">
                      {formatUtc(alert.startedAt, false)} → {alert.endedAt ? formatUtc(alert.endedAt, false) : "Active"}
                    </span>
                    <span className="mt-0.5 block font-mono text-[0.62rem] text-[#7f8fae]">
                      peak z <span className="text-[#ff8aa0]">{alert.peakZ.toFixed(2)}</span> · recon{" "}
                      <span className="text-[#d6e0f0]">{alert.reconstructionError.toFixed(3)}</span> · {alert.segments} seg
                    </span>
                  </span>
                  {alert.thumbnail ? (
                    <img src={alert.thumbnail} alt="" className="h-12 w-[4.5rem] shrink-0 rounded border border-white/10 object-cover" />
                  ) : null}
                </button>

                <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/[0.06] px-2.5 py-1.5 font-mono text-[0.62rem]">
                  <div className="flex items-center gap-1.5">
                    {alert.status === "open" ? (
                      <button
                        type="button"
                        onClick={() => onAcknowledge(alert.id)}
                        className="rounded border border-amber-300/35 bg-amber-300/10 px-2 py-0.5 text-amber-200 hover:bg-amber-300/20"
                      >
                        Ack
                      </button>
                    ) : null}
                    <select
                      aria-label={`Assign ${label} incident`}
                      value={alert.assignee ?? ""}
                      onChange={(e) => onAssign(alert.id, e.target.value)}
                      className="h-6 rounded border border-white/10 bg-[#060a14] px-1.5 text-[0.62rem] text-[#d6e0f0]"
                    >
                      <option value="">Unassigned</option>
                      {ASSIGNEES.map((person) => (
                        <option key={person} value={person}>
                          {person}
                        </option>
                      ))}
                    </select>
                  </div>
                  {alert.status === "resolved" ? (
                    <button
                      type="button"
                      onClick={() => onReopen(alert.id)}
                      className="rounded border border-white/15 px-2 py-0.5 text-[#c5d1e6] hover:border-white/30"
                    >
                      Reopen
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onResolve(alert.id)}
                      className="rounded border border-emerald-400/35 bg-emerald-400/10 px-2 py-0.5 text-emerald-300 hover:bg-emerald-400/20"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
