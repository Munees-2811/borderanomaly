export const CAMERA_GATEWAY_URL = process.env.NEXT_PUBLIC_CAMERA_GATEWAY_URL?.replace(/\/+$/, "") ?? "";

export interface GatewayCamera {
  id: string;
  name: string;
  streamUrl: string;
  connected: boolean;
  people: TrackedPerson[];
  events: BehaviorEvent[];
  zones: CameraZone[];
}

export interface TrackedPerson {
  id: number;
  bbox: [number, number, number, number];
  score: number;
  direction: string | null;
  stationarySeconds: number;
  zones: string[];
}

export interface BehaviorEvent {
  id: number;
  kind: "zone_entry" | "loitering";
  at: string;
  trackId: number;
  zone: string | null;
  direction: string | null;
  stationarySeconds: number;
}

export interface CameraZone {
  id: string;
  name: string;
  points: [number, number][];
}

export function parseGatewayCamera(camera: unknown): GatewayCamera {
  if (!camera || typeof camera !== "object") throw new Error("The camera gateway returned an invalid camera.");
  const row = camera as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.name !== "string" || typeof row.streamUrl !== "string") {
    throw new Error("The camera gateway returned an incomplete camera.");
  }
  return {
    id: row.id,
    name: row.name,
    streamUrl: row.streamUrl,
    connected: row.connected === true,
    people: Array.isArray(row.people) ? (row.people as TrackedPerson[]) : [],
    events: Array.isArray(row.events) ? (row.events as BehaviorEvent[]) : [],
    zones: Array.isArray(row.zones) ? (row.zones as CameraZone[]) : [],
  };
}

export function parseGatewayCameras(payload: unknown): GatewayCamera[] {
  if (!payload || typeof payload !== "object" || !("cameras" in payload) || !Array.isArray(payload.cameras)) {
    throw new Error("The camera gateway returned an invalid camera list.");
  }
  return payload.cameras.map(parseGatewayCamera);
}
