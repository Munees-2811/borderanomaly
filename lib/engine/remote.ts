/**
 * Optional hosted scoring backend (server/fastapi_app.py). Enabled only when the build-time
 * environment variable NEXT_PUBLIC_API_URL is set; otherwise the in-browser engine is used.
 * Requests are batched; any failure marks the backend offline and the browser engine
 * continues seamlessly.
 */

export interface RemoteResult {
  z: number;
  label: number;
  reconstructionError: number;
  pc: [number, number, number];
}

export const REMOTE_API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ?? "";

const FLUSH_INTERVAL_MS = 400;
const MAX_BATCH = 64;
const HEALTH_INTERVAL_MS = 15_000;

type Resolver = (result: RemoteResult | null) => void;

export class RemoteScorer {
  private queue: { features: number[]; resolve: Resolver }[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private healthTimer: ReturnType<typeof setInterval> | null = null;
  private online = false;

  constructor(
    private readonly baseUrl: string,
    private readonly onStatus: (online: boolean) => void,
  ) {}

  get isOnline(): boolean {
    return this.online;
  }

  start(): void {
    void this.checkHealth();
    this.healthTimer = setInterval(() => void this.checkHealth(), HEALTH_INTERVAL_MS);
  }

  stop(): void {
    if (this.healthTimer) clearInterval(this.healthTimer);
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.queue.forEach((item) => item.resolve(null));
    this.queue = [];
  }

  score(features: Float64Array): Promise<RemoteResult | null> {
    if (!this.online) return Promise.resolve(null);
    return new Promise((resolve) => {
      this.queue.push({ features: Array.from(features), resolve });
      if (this.queue.length >= MAX_BATCH) void this.flush();
      else if (!this.flushTimer) this.flushTimer = setTimeout(() => void this.flush(), FLUSH_INTERVAL_MS);
    });
  }

  private setOnline(online: boolean) {
    if (online !== this.online) {
      this.online = online;
      this.onStatus(online);
    }
  }

  private async checkHealth() {
    try {
      const response = await fetch(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(4000) });
      this.setOnline(response.ok);
    } catch {
      this.setOnline(false);
    }
  }

  private async flush() {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    const batch = this.queue.splice(0, MAX_BATCH);
    if (batch.length === 0) return;
    try {
      const response = await fetch(`${this.baseUrl}/score`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ features: batch.map((item) => item.features) }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = (await response.json()) as { results: RemoteResult[] };
      batch.forEach((item, i) => item.resolve(body.results[i] ?? null));
    } catch {
      this.setOnline(false);
      batch.forEach((item) => item.resolve(null));
    }
  }
}
