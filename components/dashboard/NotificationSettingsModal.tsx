"use client";

import { useEffect, useId, useState, type FormEvent } from "react";

import { Icon } from "@/components/ui/Icon";
import type { NotificationSettings } from "@/hooks/useSentinel";

interface NotificationSettingsModalProps {
  open: boolean;
  settings: NotificationSettings;
  onClose: () => void;
  onSave: (settings: NotificationSettings) => Promise<void>;
  onTest: (settings: NotificationSettings) => Promise<{
    sent: boolean;
    status: string;
    webhook: { ok: boolean; detail: string } | null;
    email: { ok: boolean; detail: string } | null;
  }>;
}

export function NotificationSettingsModal({ open, settings, onClose, onSave, onTest }: NotificationSettingsModalProps) {
  const titleId = useId();
  const [draft, setDraft] = useState<NotificationSettings>(settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(settings);
    setError(null);
    setFeedback(null);
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await onSave(draft);
      setFeedback("Notification settings saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save notification settings.");
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const delivery = await onTest(draft);
      const parts: string[] = [];
      if (delivery.webhook) parts.push(`Webhook: ${delivery.webhook.ok ? "OK" : delivery.webhook.detail}`);
      if (delivery.email) parts.push(`Email: ${delivery.email.ok ? "OK" : delivery.email.detail}`);
      if (!parts.length) {
        setError("Configure a webhook URL or email recipient before testing.");
      } else if (delivery.sent) {
        setFeedback(`Test sent (${parts.join(" · ")}).`);
      } else {
        setError(`Test failed (${parts.join(" · ")}).`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Test notification failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-sentinel-cyan/25 bg-[#0a1120] p-5 text-[#e8eef8] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 id={titleId} className="font-mono text-xs uppercase tracking-[0.14em] text-white">
            Incident notifications
          </h2>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md px-2 py-1 font-mono text-xs text-[#7f8fae] hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="mt-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#060a14] px-3 py-2.5">
            <div>
              <p className="text-xs font-medium text-white">Enable automatic alerts</p>
              <p className="text-[0.68rem] text-[#7f8fae]">Dispatch notifications when new incidents meet severity threshold</p>
            </div>
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
              aria-label="Enable automatic alerts"
              className="size-4 accent-sentinel-cyan"
            />
          </div>

          <label className="flex flex-col gap-1.5 text-xs text-[#c5d1e6]">
            <span>Minimum severity</span>
            <select
              value={draft.minSeverity}
              onChange={(e) => setDraft({ ...draft, minSeverity: e.target.value as NotificationSettings["minSeverity"] })}
              className="h-9 rounded-lg border border-white/10 bg-[#060a14] px-3 text-sm text-white focus:border-sentinel-cyan/60 focus:outline-none"
            >
              <option value="elevated">Elevated (&gt; 1.0× threshold)</option>
              <option value="high">High (&gt; 1.5× threshold)</option>
              <option value="critical">Critical (&gt; 2.5× threshold)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-xs text-[#c5d1e6]">
            <span>Webhook URL (Slack, Discord, Teams, or custom HTTP POST)</span>
            <input
              type="url"
              value={draft.webhookUrl}
              onChange={(e) => setDraft({ ...draft, webhookUrl: e.target.value })}
              placeholder="https://hooks.slack.com/services/..."
              className="h-9 rounded-lg border border-white/10 bg-[#060a14] px-3 font-mono text-xs text-white placeholder:text-[#556380] focus:border-sentinel-cyan/60 focus:outline-none"
            />
          </label>

          <div className="rounded-lg border border-white/10 bg-[#060a14]/70 p-3">
            <label className="flex items-center justify-between text-xs font-medium text-white">
              <span>Email notifications (SMTP)</span>
              <input
                type="checkbox"
                checked={draft.emailEnabled}
                onChange={(e) => setDraft({ ...draft, emailEnabled: e.target.checked })}
                className="size-4 accent-sentinel-cyan"
              />
            </label>
            {draft.emailEnabled ? (
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-[0.7rem] text-[#c5d1e6] sm:col-span-2">
                  <span>Recipients (comma-separated)</span>
                  <input
                    type="text"
                    value={draft.emailTo}
                    onChange={(e) => setDraft({ ...draft, emailTo: e.target.value })}
                    placeholder="ops@example.com, security@example.com"
                    className="h-8 rounded border border-white/10 bg-[#060a14] px-2.5 text-xs text-white placeholder:text-[#556380]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[0.7rem] text-[#c5d1e6]">
                  <span>SMTP host</span>
                  <input
                    type="text"
                    value={draft.smtpHost}
                    onChange={(e) => setDraft({ ...draft, smtpHost: e.target.value })}
                    placeholder="smtp.gmail.com"
                    className="h-8 rounded border border-white/10 bg-[#060a14] px-2.5 text-xs text-white placeholder:text-[#556380]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[0.7rem] text-[#c5d1e6]">
                  <span>SMTP port</span>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={draft.smtpPort}
                    onChange={(e) => setDraft({ ...draft, smtpPort: Number(e.target.value) || 587 })}
                    className="h-8 rounded border border-white/10 bg-[#060a14] px-2.5 text-xs text-white"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[0.7rem] text-[#c5d1e6]">
                  <span>SMTP user</span>
                  <input
                    type="text"
                    value={draft.smtpUser}
                    onChange={(e) => setDraft({ ...draft, smtpUser: e.target.value })}
                    placeholder="alerts@example.com"
                    className="h-8 rounded border border-white/10 bg-[#060a14] px-2.5 text-xs text-white placeholder:text-[#556380]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[0.7rem] text-[#c5d1e6]">
                  <span>From address</span>
                  <input
                    type="text"
                    value={draft.smtpFrom}
                    onChange={(e) => setDraft({ ...draft, smtpFrom: e.target.value })}
                    placeholder="sentinel@example.com"
                    className="h-8 rounded border border-white/10 bg-[#060a14] px-2.5 text-xs text-white placeholder:text-[#556380]"
                  />
                </label>
                <p className="text-[0.66rem] text-[#7f8fae] sm:col-span-2">
                  Set <code className="text-[#c5d1e6]">SMTP_PASS</code> on the API server environment for authenticated SMTP.
                </p>
              </div>
            ) : null}
          </div>

          {error ? (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-sentinel-red/40 bg-sentinel-red/10 p-2.5 text-xs text-[#ffc2ce]">
              <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}
          {feedback ? (
            <p role="status" className="rounded-lg border border-sentinel-cyan/30 bg-sentinel-cyan/10 p-2.5 text-xs text-[#bdfbff]">
              {feedback}
            </p>
          ) : null}

          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleTest()}
              className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 font-mono text-xs text-[#d6e0f0] hover:border-white/30 disabled:opacity-50"
            >
              Send test
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="rounded-lg border border-white/10 px-3.5 py-2 text-xs text-[#c5d1e6] hover:border-white/25 disabled:opacity-50"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg border border-sentinel-cyan/50 bg-sentinel-cyan/15 px-4 py-2 font-mono text-xs font-medium text-sentinel-cyan hover:bg-sentinel-cyan/25 disabled:opacity-50"
              >
                {busy ? "Saving…" : "Save settings"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
