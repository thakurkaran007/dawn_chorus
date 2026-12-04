import { Router, type Request, type Response } from "express";
import { EventEmitter } from "node:events";
import prisma from "../db";

export const eventsRouter = Router();

interface DetectionInput {
  scientific_name: string;
  common_name?: string;
  confidence: number;
}

interface EventBody {
  device_id: string;
  event_id: string;
  timestamp_utc: string;
  segment_duration_sec: number;
  clip_url?: string;
  detections: DetectionInput[];
  system_metrics?: {
    inference_latency_ms?: number;
    cpu_usage_pct?: number;
    memory_usage_mb?: number;
    battery_pct?: number;
    power_source?: string;
  };
  // Soundscape indices the Pi derives from the raw audio segment itself
  // (spectral/energy analysis), independent of what got classified above.
  // All optional — older firmware that doesn't compute these yet should
  // keep working unmodified.
  habitat_metrics?: {
    biological_activity_ratio?: number;
    bird_activity_ratio?: number;
    anthropogenic_noise_ratio?: number;
    biological_health_score?: number;
  };
}

// Fired whenever a new event is durably stored. The SSE stream below
// subscribes to this so genuinely new pushes from a Pi reach any open
// dashboard tab immediately, no polling required. In-process only — if
// this ever runs behind multiple server instances, swap this for a
// Postgres LISTEN/NOTIFY channel or a small pub/sub (Redis) instead.
export const eventBus = new EventEmitter();
eventBus.setMaxListeners(0);

function isRatio(v: unknown): v is number {
  return typeof v === "number" && !Number.isNaN(v) && v >= 0 && v <= 1;
}

function validateHabitatMetrics(m: any): boolean {
  // Absent entirely is fine (older firmware). If present, each field is
  // individually optional but must be well-formed when included, since a
  // garbage ratio would silently corrupt the windowed averages later.
  if (m == null) return true;
  if (typeof m !== "object") return false;
  return (
    (m.biological_activity_ratio === undefined || isRatio(m.biological_activity_ratio)) &&
    (m.bird_activity_ratio === undefined || isRatio(m.bird_activity_ratio)) &&
    (m.anthropogenic_noise_ratio === undefined || isRatio(m.anthropogenic_noise_ratio)) &&
    (m.biological_health_score === undefined ||
      (typeof m.biological_health_score === "number" &&
        !Number.isNaN(m.biological_health_score) &&
        m.biological_health_score >= 0 &&
        m.biological_health_score <= 100))
  );
}

// events.event_id and devices.device_id are uuid columns: anything else would fail
// inside Prisma with a 500, so refuse it up front with a 400.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateEventBody(body: any): body is EventBody {
  return (
    !!body &&
    typeof body.event_id === "string" &&
    UUID_RE.test(body.event_id) &&
    typeof body.device_id === "string" &&
    UUID_RE.test(body.device_id) &&
    typeof body.timestamp_utc === "string" &&
    !Number.isNaN(new Date(body.timestamp_utc).getTime()) &&
    typeof body.segment_duration_sec === "number" &&
    Array.isArray(body.detections) &&
    body.detections.every(
      (d: any) =>
        d &&
        typeof d.scientific_name === "string" &&
        typeof d.confidence === "number"
    ) &&
    validateHabitatMetrics(body.habitat_metrics)
  );
}

function formatEvent(e: {
  eventId: string;
  deviceId: string;
  timestampUtc: Date | string;
  topPrediction: string | null;
  biologicalActivityRatio?: number | null;
  birdActivityRatio?: number | null;
  anthropogenicNoiseRatio?: number | null;
  biologicalHealthScore?: number | null;
  detections: { confidence: number; species: { scientificName: string; commonName: string } }[];
}) {
  return {
    event_id: e.eventId,
    device_id: e.deviceId,
    timestamp_utc: e.timestampUtc,
    top_prediction: e.topPrediction,
    habitat_metrics: {
      biological_activity_ratio: e.biologicalActivityRatio ?? null,
      bird_activity_ratio: e.birdActivityRatio ?? null,
      anthropogenic_noise_ratio: e.anthropogenicNoiseRatio ?? null,
      biological_health_score: e.biologicalHealthScore ?? null,
    },
    detections: e.detections
      .slice()
      .sort((a, b) => b.confidence - a.confidence)
      .map((d) => ({
        scientific_name: d.species.scientificName,
        common_name: d.species.commonName,
        confidence: d.confidence,
      }))
  };
}

// POST /api/events — a Pi pushes one detection event.
// Idempotent on event_id: safe for the Pi to retry after a dropped
// connection without creating duplicate rows.
eventsRouter.post("/", async (req: any, res: Response) => {
  const body = req.body;

  if (!validateEventBody(body)) {
    console.warn("POST /api/events failed: malformed event payload", {
      event_id: body?.event_id,
      device_id: body?.device_id,
    });
    return res.status(400).json({ error: "Malformed event payload" });
  }

  // If an API-key middleware has identified the device, don't trust a
  // mismatched device_id in the body. (Nothing sets req.device yet, so this
  // only applies once such a middleware is added in app.ts.)
  if (req.device && req.device.deviceId !== body.device_id) {
    console.warn("POST /api/events failed: device mismatch", {
      authenticated_device_id: req.device!.deviceId,
      device_id: body.device_id,
      event_id: body.event_id,
    });
    return res.status(403).json({ error: "device_id does not match authenticated device" });
  }

  // The device must be registered first (POST /api/devices/register):
  // events.device_id points at a row in devices. An unknown device gets a
  // clear 404 instead of a foreign-key error, and the Pi registers and
  // resends. Duplicate check is inside try so a database error can't crash
  // the process (Express 4 does not catch rejected async handlers).
  try {
    const device = await prisma.device.findUnique({
      where: { deviceId: body.device_id },
      select: { deviceId: true },
    });
    if (!device) {
      console.warn("POST /api/events failed: device not registered", {
        device_id: body.device_id,
        event_id: body.event_id,
      });
      return res.status(404).json({
        error: "Device not registered",
        register: "POST /api/devices/register",
        device_id: body.device_id,
      });
    }

    const existing = await prisma.event.findUnique({
      where: { eventId: body.event_id },
      select: { eventId: true },
    });
    if (existing) {
      console.log("POST /api/events duplicate ignored", {
        event_id: body.event_id,
        device_id: body.device_id,
      });
      return res.status(409).json({ status: "duplicate", event_id: body.event_id });
    }
  } catch (err) {
    console.error("POST /api/events failed: lookup error", {
      event_id: body.event_id,
      device_id: body.device_id,
      error: err,
    });
    return res.status(500).json({ error: "Failed to store event" });
  }

  const topDetection = body.detections.length
    ? body.detections.reduce((best, d) => (d.confidence > best.confidence ? d : best))
    : null;

  const metrics = body.system_metrics ?? {};
  const habitat = body.habitat_metrics ?? {};

  try {
    const stored = await prisma.$transaction(async (tx) => {
      // Make sure every species referenced by this event exists, and
      // remember its id so we can link detections without a re-query.
      const speciesIdByName = new Map<string, number>();
      for (const d of body.detections) {
        const species = await tx.species.upsert({
          where: { scientificName: d.scientific_name },
          update: {},
          create: {
            scientificName: d.scientific_name,
            commonName: d.common_name ?? d.scientific_name,
          },
        });
        speciesIdByName.set(d.scientific_name, species.speciesId);
      }

      const created = await tx.event.create({
        data: {
          eventId: body.event_id,
          deviceId: body.device_id,
          timestampUtc: new Date(body.timestamp_utc),
          segmentDurationSec: body.segment_duration_sec,
          clipUrl: body.clip_url,
          topPrediction: topDetection?.scientific_name,
          // Int column: a fractional latency would make Prisma throw.
          inferenceLatencyMs:
            metrics.inference_latency_ms == null ? undefined : Math.round(metrics.inference_latency_ms),
          cpuUsagePct: metrics.cpu_usage_pct,
          memoryUsageMb: metrics.memory_usage_mb,
          batteryPct: metrics.battery_pct,
          powerSource: metrics.power_source,
          biologicalActivityRatio: habitat.biological_activity_ratio,
          birdActivityRatio: habitat.bird_activity_ratio,
          anthropogenicNoiseRatio: habitat.anthropogenic_noise_ratio,
          biologicalHealthScore: habitat.biological_health_score,
          detections: {
            create: body.detections.map((d) => ({
              speciesId: speciesIdByName.get(d.scientific_name)!,
              confidence: d.confidence,
            })),
          },
        },
        include: { detections: { include: { species: true } } },
      });

      return created;
    });

    console.log("POST /api/events stored successfully", {
      event_id: body.event_id,
      device_id: body.device_id,
      detections: body.detections.length,
    });

    // Push to any dashboards currently streaming — see GET /recent/stream.
    eventBus.emit("new-event", formatEvent(stored));

    return res.status(201).json({ status: "stored", event_id: body.event_id });
  } catch (err: any) {
    // Two retries racing each other can both pass the findUnique check
    // above before either commits — the unique constraint on event_id
    // is the real guarantee, this just gives a clean response for it.
    if (err.code === "P2002") {
      console.log("POST /api/events duplicate detected during write", {
        event_id: body.event_id,
        device_id: body.device_id,
      });
      return res.status(409).json({ status: "duplicate", event_id: body.event_id });
    }
    // The device was deleted between the check above and this write.
    if (err.code === "P2003") {
      return res.status(404).json({
        error: "Device not registered",
        register: "POST /api/devices/register",
        device_id: body.device_id,
      });
    }
    console.error("POST /api/events failed", {
      event_id: body.event_id,
      device_id: body.device_id,
      error: err,
    });
    return res.status(500).json({ error: "Failed to store event" });
  }
});

// GET /api/events/recent — plain snapshot for the live feed.
// Pass `since` (an ISO timestamp) on repeat polls so you only fetch what's
// new instead of re-fetching the same last N events every time. Prefer
// GET /recent/stream (below) for a dashboard tab — this one stays around
// as a simple fallback and for anything that just wants a one-shot fetch.
eventsRouter.get("/recent", async (req, res) => {
  try {
    const rawLimit = parseInt(String(req.query.limit ?? "20"), 10);
    const limit = Math.min(Math.max(Number.isNaN(rawLimit) ? 20 : rawLimit, 1), 100);

    const deviceId = req.query.device_id ? String(req.query.device_id) : undefined;

    let since: Date | undefined;
    if (req.query.since) {
      since = new Date(String(req.query.since));
      if (Number.isNaN(since.getTime())) {
        console.warn("GET /api/events/recent failed: invalid since timestamp", {
          since: req.query.since,
          device_id: deviceId,
          limit,
        });
        return res.status(400).json({ error: "Invalid `since` timestamp" });
      }
    }

    const events = await prisma.event.findMany({
      where: {
        ...(deviceId ? { deviceId } : {}),
        ...(since ? { timestampUtc: { gt: since } } : {}),
      },
      orderBy: { timestampUtc: "desc" },
      take: limit,
      include: { detections: { include: { species: true } } },
    });

    const payload = events.map(formatEvent);

    console.log("GET /api/events/recent succeeded", {
      device_id: deviceId ?? "all",
      limit,
      since: since?.toISOString() ?? null,
      count: payload.length,
    });

    return res.status(200).json(payload);
  } catch (err) {
    console.error("GET /api/events/recent failed", {
      device_id: req.query.device_id ? String(req.query.device_id) : undefined,
      error: err,
    });
    return res.status(500).json({ error: "Failed to fetch recent events" });
  }
});

// GET /api/events/recent/stream — chunked, then live, over SSE.
//
// On connect this replays the existing backlog (newest history first is
// what the UI wants on screen, but we walk it oldest -> newest so each
// chunk the client prepends lands in the right order) in small batches
// with a short delay between them, so a dashboard opened cold "fills in"
// instead of popping in all at once — this is what makes a few thousand
// seeded rows read as a living feed instead of a static dump. Once the
// backlog is drained the connection stays open and any subsequent
// `new-event` from POST /api/events (a real Pi push) is forwarded the
// instant it lands, no poll interval needed.
//
// Query params:
//   device_id     - optional filter
//   backlog       - how many historical events to replay (default 500, max 2000)
//   chunk_size    - events per SSE message during replay (default 8)
//   chunk_delay_ms- pause between replay chunks (default 250)
eventsRouter.get("/recent/stream", async (req, res) => {
  const deviceId = req.query.device_id ? String(req.query.device_id) : undefined;

  const backlog = Math.min(
    Math.max(parseInt(String(req.query.backlog ?? "500"), 10) || 500, 0),
    2000
  );
  const chunkSize = Math.min(
    Math.max(parseInt(String(req.query.chunk_size ?? "8"), 10) || 8, 1),
    50
  );
  const chunkDelayMs = Math.min(
    Math.max(parseInt(String(req.query.chunk_delay_ms ?? "250"), 10) || 250, 0),
    5000
  );

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders?.();

  let closed = false;
  req.on("close", () => {
    closed = true;
  });

  function send(event: string, data: unknown) {
    if (closed) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  send("connected", { backlog, chunk_size: chunkSize });

  try {
    const events = await prisma.event.findMany({
      where: deviceId ? { deviceId } : {},
      orderBy: { timestampUtc: "desc" },
      take: backlog,
      include: { detections: { include: { species: true } } },
    });

    // Oldest first so chunks arrive in chronological order.
    const ordered = events.slice().reverse().map(formatEvent);

    for (let i = 0; i < ordered.length; i += chunkSize) {
      if (closed) break;
      const chunk = ordered.slice(i, i + chunkSize);
      send("events", { events: chunk, replay: true });
      if (chunkDelayMs > 0) {
        await new Promise((r) => setTimeout(r, chunkDelayMs));
      }
    }

    if (!closed) send("backlog_complete", {});
  } catch (err) {
    console.error("GET /api/events/recent/stream failed during replay", { error: err });
    if (!closed) send("error", { message: "Failed to replay backlog" });
  }

  // Live phase: forward genuinely new events as they're stored.
  const onNewEvent = (formatted: ReturnType<typeof formatEvent>) => {
    if (deviceId && formatted.device_id !== deviceId) return;
    send("events", { events: [formatted], replay: false });
  };
  eventBus.on("new-event", onNewEvent);

  req.on("close", () => {
    eventBus.off("new-event", onNewEvent);
    res.end();
  });
});