import { Router } from "express";
import { prisma } from "../db";
import { summarizeStability } from "../lib/habitatMetrics";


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