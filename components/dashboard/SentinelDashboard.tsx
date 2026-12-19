"use client";

import { useState } from "react";
import Link from "next/link";

import { Icon } from "@/components/ui/Icon";
import { useSentinel } from "@/hooks/useSentinel";

import { AddCameraModal } from "./AddCameraModal";
import { AlertFeed } from "./AlertFeed";
import { BehaviorFeed } from "./BehaviorFeed";
import { CameraList } from "./CameraList";
import { CameraTile } from "./CameraTile";
import { DashboardHeader } from "./DashboardHeader";
import { LiveScoreChart } from "./LiveScoreChart";
import { NotificationSettingsModal } from "./NotificationSettingsModal";
import { Panel } from "./Panel";
import { PcaSubspace3D } from "./PcaSubspace3D";
import { SectorRadar } from "./SectorRadar";
import { VarianceCurve } from "./VarianceCurve";

export function SentinelDashboard() {
  const sentinel = useSentinel();
  const [addCameraOpen, setAddCameraOpen] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const {
    status,
    error,
    feedMode,
    gatewayUrl,
    notificationSettings,
    weights,
    threshold,
    engineMode,
    cameras,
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
    registerBoxListener,
    registerSnapshot,
    live,
    history,
    points,
    alerts,
    activeAlertCameras,
    now,
  } = sentinel;

  const focusedCameraId = slots[focusedSlot] ?? cameras[0]?.index ?? 0;
  const focusedCamera = cameras.find((c) => c.index === focusedCameraId) ?? cameras[0]!;
  const frame = weights?.frame ?? { width: 120, height: 80, fps: 10, window: 8, stride: 2 };

  return (
    <div className="min-h-dvh bg-sentinel-bg text-[#e8eef8]">
      <DashboardHeader
        cameraCount={cameras.length}
        variance={weights?.pca.retainedVariance ?? null}
        components={weights?.pca.components ?? null}
        status={status}
        engineMode={engineMode}
        feedMode={feedMode}
      />

      <h1 className="sr-only">SENTINEL-PCA live border surveillance anomaly dashboard</h1>

      {error ? (
        <div role="alert" className="mx-auto mt-4 flex max-w-[110rem] gap-2 px-4 text-sm text-[#ffc2ce] sm:px-6">
          <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      ) : null}

      <div className="mx-auto grid max-w-[110rem] gap-4 px-4 py-4 sm:px-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1.3fr)_minmax(0,0.85fr)]">
        {/* Left: live grid + camera matrix */}
        <div className="flex min-w-0 flex-col gap-4">
          <Panel
            id="live-grid-title"
            title="Live CCTV grid"
            actions={
              <div className="flex items-center gap-2.5">
                <span className="hidden font-mono text-[0.62rem] text-[#7f8fae] sm:inline">{slots.length} analysed · click to focus</span>
                <button
                  type="button"
                  onClick={() => setAddCameraOpen(true)}
                  className="rounded border border-sentinel-cyan/40 bg-sentinel-cyan/10 px-2 py-0.5 font-mono text-[0.62rem] text-sentinel-cyan hover:bg-sentinel-cyan/20"
                >
                  + Add camera
                </button>
              </div>
            }
            bodyClassName="p-3"
          >
            <div className="grid grid-cols-2 gap-2.5">
              {slots.map((cameraIndex, slot) => {
                const camera = cameras.find((c) => c.index === cameraIndex);
                if (!camera) return null;
                return (
                  <CameraTile
                    key={camera.index}
                    slot={slot}
                    camera={camera}
                    live={live.get(camera.index)}
                    focused={slot === focusedSlot}
                    ready={status === "ready"}
                    frameWidth={frame.width}
                    frameHeight={frame.height}
                    fps={frame.fps}
                    onFocus={() => setFocusedSlot(slot)}
                    postFrame={postFrame}
                    registerBoxListener={registerBoxListener}
                    registerSnapshot={registerSnapshot}
                  />
                );
              })}
            </div>
          </Panel>
          <Panel
            id="camera-matrix-title"
            title={`Camera matrix · ${cameras.length} cameras`}
            actions={
              <button
                type="button"
                onClick={() => setAddCameraOpen(true)}
                className="font-mono text-[0.62rem] text-sentinel-cyan hover:underline"
              >
                + Add
              </button>
            }
          >
            <CameraList
              cameras={cameras}
              slots={slots}
              focusedSlot={focusedSlot}
              alertCameras={activeAlertCameras}
              onSelect={(camera) => showCamera(camera)}
              onRemove={(camera) => void removeCamera(camera)}
            />
          </Panel>
        </div>

        {/* Center: PCA subspace + metric charts */}
        <div className="flex min-w-0 flex-col gap-4">
          <Panel
            id="subspace-title"
            title="3-D PCA subspace"
            className="min-h-[26rem] flex-1"
            bodyClassName="relative"
            actions={<span className="font-mono text-[0.62rem] text-[#7f8fae]">drag to rotate</span>}
          >
            {weights ? (
              <PcaSubspace3D baseline={weights.baseline3d} centroids={weights.centroids3d} livePoints={points} explainedRatio={weights.pca.explainedRatio} />
            ) : (
              <div className="flex h-full min-h-[22rem] items-center justify-center text-sm text-[#7f8fae]">Loading PCA model…</div>
            )}
          </Panel>
          <div className="grid gap-4 md:grid-cols-2">
            <Panel
              id="variance-title"
              title="Cumulative explained variance"
              actions={weights ? <span className="font-mono text-xs text-sentinel-cyan">{(weights.pca.retainedVariance * 100).toFixed(1)}%</span> : null}
              bodyClassName="p-3"
            >
              {weights ? <VarianceCurve cumulative={weights.pca.cumulative} components={weights.pca.components} retained={weights.pca.retainedVariance} /> : null}
            </Panel>
            <Panel id="score-title" title="Live anomaly score" bodyClassName="p-3">
              <LiveScoreChart points={history.get(focusedCamera.index) ?? []} now={now} threshold={threshold} cameraLabel={focusedCamera.label} />
            </Panel>
          </div>
        </div>

        {/* Right: alert feed + radar */}
        <div className="flex min-w-0 flex-col gap-4">
          <Panel
            id="alerts-title"
            title="Real-time anomaly alert feed"
            className="xl:min-h-[30rem] xl:flex-1"
            actions={
              <div className="flex items-center gap-2">
                <span className="font-mono text-[0.62rem] text-[#7f8fae]">{alerts.length} logged</span>
                <button
                  type="button"
                  onClick={() => setNotifyOpen(true)}
                  className={`rounded border px-2 py-0.5 font-mono text-[0.62rem] ${
                    notificationSettings.enabled
                      ? "border-sentinel-cyan/40 bg-sentinel-cyan/10 text-sentinel-cyan"
                      : "border-white/15 bg-white/[0.03] text-[#c5d1e6] hover:border-white/30"
                  }`}
                >
                  {notificationSettings.enabled ? "Notify: ON" : "Notify"}
                </button>
              </div>
            }
          >
            <AlertFeed
              alerts={alerts}
              cameras={cameras}
              onSelect={(camera) => showCamera(camera)}
              onAcknowledge={(id) => void acknowledgeIncident(id)}
              onAssign={(id, assignee) => void assignIncident(id, assignee)}
              onResolve={(id) => void resolveIncident(id)}
              onReopen={(id) => void reopenIncident(id)}
            />
          </Panel>
          <Panel id="behavior-title" title="Tracked person behavior">
            <BehaviorFeed cameras={cameras} live={live} onSelect={(camera) => showCamera(camera)} />
          </Panel>
          <Panel id="radar-title" title="Tactical border sector radar">
            <SectorRadar cameras={cameras} slots={slots} alertCameras={activeAlertCameras} onSelect={(camera) => showCamera(camera)} />
          </Panel>
        </div>
      </div>

      <section aria-label="About this dashboard" className="mx-auto max-w-[110rem] px-4 pb-8 sm:px-6">
        <div className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 text-xs leading-relaxed text-[#9fb0cf] md:flex-row md:items-center md:justify-between">
          <p className="max-w-4xl">
            {feedMode === "live"
              ? "Footage: configured RTSP camera streams, relayed by the camera gateway. "
              : "Footage: prerecorded UCSD Ped2 CCTV benchmark clips. "}
            Frames are analysed as 336-D motion and appearance features → PCA ({weights?.pca.components ?? "—"} components) → HDBSCAN routine
            clusters learned from normal-only footage. A segment is labelled −1 when its outlier score exceeds z = {threshold}.
          </p>
          <div className="flex shrink-0 gap-2">
            <Link href="/overview#validation" className="rounded-md border border-white/10 px-3 py-1.5 text-[#d6e0f0] hover:border-white/25">
              Validation results
            </Link>
            <Link href="/lab" className="rounded-md border border-sentinel-cyan/40 bg-sentinel-cyan/10 px-3 py-1.5 text-sentinel-cyan hover:bg-sentinel-cyan/20">
              Open Analysis Lab
            </Link>
          </div>
        </div>
      </section>

      <AddCameraModal
        open={addCameraOpen}
        defaultGatewayUrl={gatewayUrl}
        onClose={() => setAddCameraOpen(false)}
        onAddWebcam={addWebcamCamera}
        onAddRtsp={addRtspCamera}
      />
      <NotificationSettingsModal
        open={notifyOpen}
        settings={notificationSettings}
        onClose={() => setNotifyOpen(false)}
        onSave={saveNotificationSettings}
        onTest={sendTestNotification}
      />
    </div>
  );
}
