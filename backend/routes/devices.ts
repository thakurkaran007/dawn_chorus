import { Router } from "express";
import { summarizeStability } from "../lib/habitatMetrics";
import prisma from "../db";



export const devicesRouter = Router();

// Expected gap between pushes from a healthy Pi — tune this to match your
// actual segment length. A device is marked offline once it's been silent
// for more than OFFLINE_MULTIPLIER times that interval.
const EXPECTED_PUSH_INTERVAL_MS = 60 * 1000;
const OFFLINE_MULTIPLIER = 2;

// How many recent events to average latency over, so one slow inference
// doesn't make a device look unhealthy.
const LATENCY_SAMPLE_SIZE = 20;

// How many recent readings to keep for the battery/latency sparklines on
// the station panel. Oldest -> newest once returned.
const HISTORY_SAMPLE_SIZE = 24;

const DAY_MS = 24 * 60 * 60 * 1000;

// GET /api/devices/status — system health panel.
// With a single field station this doubles as the "station panel" payload,
// so it carries a bit more than raw online/offline: a rolling uptime
// estimate and short history arrays for sparklines, computed here so the
// frontend never has to re-derive them from raw events.
devicesRouter.get("/status", async (req, res) => {
  try {
    const devices = await prisma.device.findMany({
      select: {
        deviceId: true,
        name: true,
        events: {
          orderBy: { timestampUtc: "desc" },
          take: HISTORY_SAMPLE_SIZE,
          select: {
            timestampUtc: true,
            inferenceLatencyMs: true,
            batteryPct: true,
            powerSource: true,
            biologicalActivityRatio: true,
            birdActivityRatio: true,
            anthropogenicNoiseRatio: true,
            biologicalHealthScore: true,
          },
        },
      },
    });

    const now = Date.now();
    const since24h = new Date(now - DAY_MS);

    const payload = await Promise.all(
      devices.map(async (d) => {
        const recent = d.events;
        const last = recent[0];

        const lastSeen = last?.timestampUtc ?? null;
        const online = lastSeen
          ? now - lastSeen.getTime() < EXPECTED_PUSH_INTERVAL_MS * OFFLINE_MULTIPLIER
          : false;

        const latencySample = recent.slice(0, LATENCY_SAMPLE_SIZE);
        const latencies = latencySample
          .map((e) => e.inferenceLatencyMs)
          .filter((v): v is number => v != null);
        const avgLatencyMs = latencies.length
          ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
          : null;

        // Habitat health: current snapshot is just whatever the most recent
        // push carried (these are per-segment values from the Pi, there's
        // nothing to average for "current"). Stability, on the other hand,
        // is a property of the series, so it's computed over the same
        // HISTORY_SAMPLE_SIZE window as the sparklines below.
        const biologicalActivityStability = summarizeStability(
          recent.map((e) => e.biologicalActivityRatio)
        );

        // Uptime over the last 24h: how many of the pushes we'd expect from
        // a healthy device actually showed up, capped at 100%. This is a
        // cheap proxy — it doesn't know about legitimate quiet periods
        // (e.g. no birdsong at 3am), just push cadence.
        const totalEvents24h = await prisma.event.count({
          where: { deviceId: d.deviceId, timestampUtc: { gte: since24h } },
        });
        const expectedPushes24h = DAY_MS / EXPECTED_PUSH_INTERVAL_MS;
        const uptimePct24h = Math.max(
          0,
          Math.min(100, Math.round((totalEvents24h / expectedPushes24h) * 100))
        );

        // Oldest -> newest for sparklines.
        const history = [...recent].reverse().map((e) => ({
          t: e.timestampUtc,
          battery_pct: e.batteryPct,
          latency_ms: e.inferenceLatencyMs,
          biological_activity_ratio: e.biologicalActivityRatio,
          bird_activity_ratio: e.birdActivityRatio,
          anthropogenic_noise_ratio: e.anthropogenicNoiseRatio,
          biological_health_score: e.biologicalHealthScore,
        }));

        return {
          device_id: d.deviceId,
          name: d.name,
          online,
          last_seen: lastSeen,
          avg_latency_ms: avgLatencyMs,
          battery_pct: last?.batteryPct ?? null,
          power_source: last?.powerSource ?? null,
          uptime_pct_24h: uptimePct24h,
          total_events_24h: totalEvents24h,
          habitat_health: {
            biological_activity_ratio: last?.biologicalActivityRatio ?? null,
            bird_activity_ratio: last?.birdActivityRatio ?? null,
            anthropogenic_noise_ratio: last?.anthropogenicNoiseRatio ?? null,
            biological_health_score: last?.biologicalHealthScore ?? null,
            biological_activity_stability_pct: biologicalActivityStability.stabilityPct,
          },
          history,
        };
      })
    );

    console.log("GET /api/devices/status succeeded", {
      devices: payload.length,
    });
    return res.status(200).json(payload);
  } catch (err) {
    console.error("GET /api/devices/status failed", { error: err });
    return res.status(500).json({ error: "Failed to fetch device status" });
  }
});

// POST /api/devices/register — a Pi registers itself before it sends events.
// Events from an unregistered device are refused (404 from POST /api/events),
// so the Pi calls this once at start-up and again if it ever gets that 404.
//
// Body (JSON, every field optional):
//   device_id     UUID the Pi made for itself. Omit it and the server makes one
//                 and returns it (the Pi must then keep it).
//   name          station name shown on the dashboard (max 100 characters)
//   location_lat  -90..90
//   location_lng  -180..180
//
// Safe to call again: an existing device answers 200 "already_registered"
// (and its name / location are updated if given); a new one answers 201.
// There are no API keys in this deployment, so api_key_hash holds a marker.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NAME_MAX = 100;
const DEVICE_FIELDS = {
  deviceId: true,
  name: true,
  locationLat: true,
  locationLng: true,
  createdAt: true,
} as const;

function formatDevice(d: {
  deviceId: string;
  name: string;
  locationLat: number | null;
  locationLng: number | null;
  createdAt: Date;
}) {
  return {
    device_id: d.deviceId,
    name: d.name,
    location_lat: d.locationLat,
    location_lng: d.locationLng,
    created_at: d.createdAt,
  };
}

function badCoordinate(v: unknown, limit: number): boolean {
  return v != null && (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > limit);
}

devicesRouter.post("/register", async (req, res) => {
  const body = req.body ?? {};
  const deviceId: string | undefined = body.device_id ?? undefined;

  if (deviceId !== undefined && (typeof deviceId !== "string" || !UUID_RE.test(deviceId))) {
    console.warn("POST /api/devices/register failed: device_id is not a UUID", { device_id: deviceId });
    return res.status(400).json({ error: "device_id must be a UUID" });
  }

  let name: string | undefined;
  if (body.name != null) {
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > NAME_MAX) {
      console.warn("POST /api/devices/register failed: invalid name", { device_id: deviceId });
      return res
        .status(400)
        .json({ error: `name must be a non-empty string of at most ${NAME_MAX} characters` });
    }
    name = body.name.trim();
  }

  if (badCoordinate(body.location_lat, 90) || badCoordinate(body.location_lng, 180)) {
    console.warn("POST /api/devices/register failed: invalid location", { device_id: deviceId });
    return res
      .status(400)
      .json({ error: "location_lat must be between -90 and 90, location_lng between -180 and 180" });
  }
  const location = {
    ...(typeof body.location_lat === "number" ? { locationLat: body.location_lat } : {}),
    ...(typeof body.location_lng === "number" ? { locationLng: body.location_lng } : {}),
  };

  try {
    if (deviceId) {
      const existing = await prisma.device.findUnique({
        where: { deviceId },
        select: DEVICE_FIELDS,
      });
      if (existing) {
        const changes = { ...(name ? { name } : {}), ...location };
        const device = Object.keys(changes).length
          ? await prisma.device.update({ where: { deviceId }, data: changes, select: DEVICE_FIELDS })
          : existing;
        console.log("POST /api/devices/register: already registered", {
          device_id: deviceId,
          updated: Object.keys(changes),
        });
        return res.status(200).json({ status: "already_registered", ...formatDevice(device) });
      }
    }

    const device = await prisma.device.create({
      data: {
        ...(deviceId ? { deviceId } : {}),
        name: name ?? (deviceId ? `Pi ${deviceId.slice(0, 8)}` : "Bird station"),
        apiKeyHash: "none",
        ...location,
      },
      select: DEVICE_FIELDS,
    });
    console.log("POST /api/devices/register: new device", {
      device_id: device.deviceId,
      name: device.name,
    });
    return res.status(201).json({ status: "registered", ...formatDevice(device) });
  } catch (err: any) {
    // Two registrations racing: the other one created it first.
    if (err.code === "P2002" && deviceId) {
      return res.status(200).json({ status: "already_registered", device_id: deviceId });
    }
    console.error("POST /api/devices/register failed", { device_id: deviceId, error: err });
    return res.status(500).json({ error: "Failed to register device" });
  }
});