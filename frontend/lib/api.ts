export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://16.179.199.98:8080";

export interface DeviceHistoryPoint {
  t: string;
  battery_pct: number | null;
  latency_ms: number | null;
}

export interface DeviceStatus {
  device_id: string;
  name: string;
  online: boolean;
  last_seen: string | null;
  avg_latency_ms: number | null;
  battery_pct: number | null;
  power_source: string | null;
  uptime_pct_24h: number;
  total_events_24h: number;
  history: DeviceHistoryPoint[];
}

export interface DetectionSummary {
  scientific_name: string;
  common_name: string;
  confidence: number;
}

export interface RecentEvent {
  event_id: string;
  device_id: string;
  timestamp_utc: string;
  top_prediction: string | null;
  detections: DetectionSummary[];
  audio_url: string | null;
}

export interface HourlyBucket {
  hour: string;
  count: number;
}

export interface StatsAggregate {
  species_counts: Record<string, number>;
  hourly_activity: HourlyBucket[];
  total_detections: number;
}

export class ApiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = "ApiError";
  }
}

async function getJSON<T>(path: string, params?: Record<string, string | undefined>): Promise<T> {
  const url = new URL(`${API_BASE}${path}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") url.searchParams.set(key, value);
    }
  }

  let res: Response;
  try {
    res = await fetch(url.toString(), { cache: "no-store" });
  } catch (err) {
    throw new ApiError(
      `Can't reach the collector at ${API_BASE}. Check that the API is running.`
    );
  }

  if (!res.ok) {
    throw new ApiError(`${path} responded with ${res.status}`, res.status);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getDevices: () => getJSON<DeviceStatus[]>("/api/devices/status"),

  getRecentEvents: (opts?: { limit?: number; deviceId?: string; since?: string }) =>
    getJSON<RecentEvent[]>("/api/events/recent", {
      limit: opts?.limit ? String(opts.limit) : undefined,
      device_id: opts?.deviceId,
      since: opts?.since,
    }),

  getStats: (opts?: { window?: string; deviceId?: string }) =>
    getJSON<StatsAggregate>("/api/stats/aggregate", {
      window: opts?.window,
      device_id: opts?.deviceId,
    }),

  clipUrl: (audioUrl: string) => `${API_BASE}${audioUrl}`,
};
