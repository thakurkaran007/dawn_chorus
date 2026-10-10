/**
 * Simulates live wildlife detections.
 *
 * Every INTERVAL_MS (default: 1 second), this script simulates ONE HOUR
 * of activity by inserting a random number of events (1-10) spread
 * randomly throughout that hour.
 *
 * Example:
 * 10:00 -> 7 events
 * 11:00 -> 2 events
 * 12:00 -> 9 events
 * 13:00 -> 1 event
 *
 * Run:
 * npx tsx scripts/simulate-live.ts
 */

import { randomUUID } from "node:crypto";
import { prisma } from "./db";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  })
);

const INTERVAL_MS = Number(args["interval-ms"] ?? 1000);
const DEVICE_NAME = args["device"] ?? "Backyard Station";

let simulatedTime: Date | null = null;

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

// Simulates the per-segment spectral/energy analysis the Pi would normally
// compute. Biophony is boosted during dawn/dusk active hours (more bird
// activity), anthropogenic noise is modeled independently, and the health
// score is a composite of both plus how many species were picked up in the
// segment — mirroring the real on-device scoring described in the schema.
function habitatMetrics(speciesCountInSegment: number, eventTime: Date) {
  const hourOfDay = eventTime.getHours();
  const isActiveHour = (hourOfDay >= 5 && hourOfDay <= 9) || (hourOfDay >= 17 && hourOfDay <= 20);

  const anthropogenicNoiseRatio = rand(0.05, 0.35);
  const biologicalActivityRatio = Math.min(
    0.97,
    rand(0.2, 0.75) + (isActiveHour ? rand(0.1, 0.2) : 0)
  );
  const birdActivityRatio = biologicalActivityRatio * rand(0.5, 0.9);
  const diversityBonus = Math.min(20, speciesCountInSegment * 8);
  const biologicalHealthScore = Math.max(
    0,
    Math.min(
      100,
      biologicalActivityRatio * 55 +
        birdActivityRatio * 20 -
        anthropogenicNoiseRatio * 35 +
        diversityBonus
    )
  );

  return {
    biologicalActivityRatio,
    birdActivityRatio,
    anthropogenicNoiseRatio,
    biologicalHealthScore,
  };
}

async function pushOneHour() {
  const device = await prisma.device.findFirst({
    where: { name: DEVICE_NAME },
  });

  if (!device) {
    console.error(`Device "${DEVICE_NAME}" not found.`);
    return;
  }

  if (!simulatedTime) {
    const latest = await prisma.event.findFirst({
      where: {
        deviceId: device.deviceId,
      },
      orderBy: {
        timestampUtc: "desc",
      },
      select: {
        timestampUtc: true,
      },
    });

    simulatedTime = latest
      ? new Date(latest.timestampUtc.getTime() + 60 * 60 * 1000)
      : new Date();
  }

  const speciesRows = await prisma.species.findMany();

  if (!speciesRows.length) {
    console.error("No species found.");
    return;
  }

  const latestBattery = await prisma.event.findFirst({
    where: {
      deviceId: device.deviceId,
    },
    orderBy: {
      timestampUtc: "desc",
    },
    select: {
      batteryPct: true,
    },
  });

  let battery = latestBattery?.batteryPct ?? 90;

  // Random number of events this hour
  const eventsThisHour = Math.floor(rand(1, 11));

  console.log(
    `\nHour ${simulatedTime.toLocaleString()} -> ${eventsThisHour} event(s)`
  );

  const offsets = Array.from(
    { length: eventsThisHour },
    () => Math.floor(rand(0, 3600))
  ).sort((a, b) => a - b);

  for (const offset of offsets) {
    const eventTime = new Date(simulatedTime.getTime() + offset * 1000);

    const shuffled = [...speciesRows].sort(() => Math.random() - 0.5);

    const detectionCount = Math.min(
      speciesRows.length,
      Math.floor(rand(1, 5)) // 1-4 detections
    );

    const picks = shuffled.slice(0, detectionCount).map((species) => ({
      species,
      confidence: rand(0.55, 0.98),
    }));

    const primary = picks.reduce((a, b) =>
      a.confidence > b.confidence ? a : b
    ).species;

    battery = Math.max(5, battery - rand(0.05, 0.2));

    const {
      biologicalActivityRatio,
      birdActivityRatio,
      anthropogenicNoiseRatio,
      biologicalHealthScore,
    } = habitatMetrics(picks.length, eventTime);

    const event = await prisma.event.create({
      data: {
        eventId: randomUUID(),
        deviceId: device.deviceId,
        timestampUtc: eventTime,
        segmentDurationSec: 3,
        topPrediction: primary.scientificName,
        inferenceLatencyMs: Math.round(rand(80, 260)),
        cpuUsagePct: rand(15, 55),
        memoryUsageMb: rand(180, 320),
        batteryPct: battery,
        powerSource: "solar+battery",
        biologicalActivityRatio,
        birdActivityRatio,
        anthropogenicNoiseRatio,
        biologicalHealthScore,
        detections: {
          create: picks.map((p) => ({
            speciesId: p.species.speciesId,
            confidence: p.confidence,
          })),
        },
      },
    });

    console.log(
      `  ${eventTime.toLocaleTimeString()} | ${event.eventId} | ${picks
        .map((p) => p.species.commonName)
        .join(", ")}`
    );
  }

  // Advance to next hour
  simulatedTime = new Date(simulatedTime.getTime() + 60 * 60 * 1000);
}

console.log(
  `Simulating "${DEVICE_NAME}" every ${INTERVAL_MS}ms (1 simulated hour per tick)`
);

pushOneHour();

const timer = setInterval(pushOneHour, INTERVAL_MS);

process.on("SIGINT", async () => {
  clearInterval(timer);
  await prisma.$disconnect();
  process.exit(0);
});