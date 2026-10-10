import { Router } from "express";
import { prisma } from "../db";
import { meanOf, summarizeStability } from "../lib/habitatMetrics";

export const statsRouter = Router();

const WINDOW_RE = /^(\d+)(h|d)$/;

function parseWindowMs(window: string): number {
  const match = WINDOW_RE.exec(window);
  if (!match) return 24 * 60 * 60 * 1000; // default: last 24h
  // @ts-ignore
  const value = parseInt(match[1], 10);
  const unitMs = match[2] === "h" ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  return value * unitMs;
}

// GET /api/stats/aggregate — computed server-side so the dashboard stays
// fast as the events table grows; the frontend never sums raw events itself.
// Recomputed on every request — no caching — so a live-pushing device shows
// up immediately instead of waiting out a stale TTL.
statsRouter.get("/aggregate", async (req, res) => {
  try {
    const windowParam = String(req.query.window ?? "24h");
    const deviceId = req.query.device_id ? String(req.query.device_id) : undefined;

    const since = new Date(Date.now() - parseWindowMs(windowParam));

    const events = await prisma.event.findMany({
      where: {
        timestampUtc: { gte: since },
        ...(deviceId ? { deviceId } : {}),
      },
      select: {
        timestampUtc: true,
        biologicalActivityRatio: true,
        birdActivityRatio: true,
        anthropogenicNoiseRatio: true,
        biologicalHealthScore: true,
        detections: {
          select: { species: { select: { commonName: true } } },
        },
      },
    });

    const speciesCounts: Record<string, number> = {};
    const hourlyBuckets: Record<string, number> = {};

    for (const event of events) {
      const hourBucket = new Date(event.timestampUtc);
      hourBucket.setMinutes(0, 0, 0);
      const hourIso = hourBucket.toISOString();
      hourlyBuckets[hourIso] = (hourlyBuckets[hourIso] ?? 0) + 1;

      for (const d of event.detections) {
        const name = d.species.commonName;
        speciesCounts[name] = (speciesCounts[name] ?? 0) + 1;
      }
    }

    const hourlyActivity = Object.entries(hourlyBuckets)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([hour, count]) => ({ hour, count }));

    // Habitat health over the selected window. The three ratios and the
    // health score are just averaged across whatever events fell in the
    // window; stability is the one figure that actually needs the whole
    // series rather than a single reduction, hence the separate helper.
    const biologicalActivityRatios = events.map((e) => e.biologicalActivityRatio);
    const habitatHealth = {
      biological_activity_ratio: meanOf(biologicalActivityRatios),
      bird_activity_ratio: meanOf(events.map((e) => e.birdActivityRatio)),
      anthropogenic_noise_ratio: meanOf(events.map((e) => e.anthropogenicNoiseRatio)),
      biological_health_score: meanOf(events.map((e) => e.biologicalHealthScore)),
      biological_activity_stability_pct: summarizeStability(biologicalActivityRatios).stabilityPct,
      sample_size: biologicalActivityRatios.filter((v) => v != null).length,
    };

    const data = {
      species_counts: speciesCounts,
      hourly_activity: hourlyActivity,
      total_detections: events.reduce((sum, e) => sum + e.detections.length, 0),
      habitat_health: habitatHealth,
    };

    console.log("GET /api/stats/aggregate succeeded", {
      window: windowParam,
      device_id: deviceId ?? "all",
      events: events.length,
    });
    return res.status(200).json(data);
  } catch (err) {
    console.error("GET /api/stats/aggregate failed", {
      window: req.query.window ? String(req.query.window) : "24h",
      device_id: req.query.device_id ? String(req.query.device_id) : undefined,
      error: err,
    });
    return res.status(500).json({ error: "Failed to compute stats" });
  }
});
