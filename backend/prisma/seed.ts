/**
 * Seeds a demo device plus ~48h of realistic-looking history so the
 * dashboard has something to show on first run, instead of every panel
 * sitting in its empty/loading state.
 *
 * Run with:  npx tsx scripts/seed-demo-data.ts
 * (or add "seed": "tsx scripts/seed-demo-data.ts" to package.json scripts)
 *
 * Safe to re-run: it reuses the device named DEVICE_NAME below if one
 * already exists, and event_id is deterministic per hour-slot so re-runs
 * don't pile up duplicate rows.
 */
import { createHash } from "node:crypto";
import { prisma } from "../db";


const DEVICE_NAME = "Backyard Station";
const HOURS_OF_HISTORY = 48;

const SPECIES = [
  { scientificName: "Turdus migratorius", commonName: "American Robin" },
  { scientificName: "Cyanocitta cristata", commonName: "Blue Jay" },
  { scientificName: "Poecile atricapillus", commonName: "Black-capped Chickadee" },
  { scientificName: "Melospiza melodia", commonName: "Song Sparrow" },
  { scientificName: "Sitta carolinensis", commonName: "White-breasted Nuthatch" },
  { scientificName: "Cardinalis cardinalis", commonName: "Northern Cardinal" },
];

function seededEventId(hourIndex: number) {
  const hash = createHash("sha1").update(`demo-seed-${hourIndex}`).digest("hex");
  return [hash.slice(0, 8), hash.slice(8, 12), hash.slice(12, 16), hash.slice(16, 20), hash.slice(20, 32)].join("-");
}

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

// Simulates the per-segment spectral/energy analysis the Pi would normally
// compute. Biophony is boosted during the dawn/dusk active hours (more bird
// activity), anthropogenic noise is modeled independently, and the health
// score is a composite of both plus how many species were picked up in the
// segment — mirroring the real on-device scoring described in the schema.
function habitatMetrics(speciesCountInSegment: number, isActiveHour: boolean) {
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

async function main() {
  let device = await prisma.device.findFirst({ where: { name: DEVICE_NAME } });
  if (!device) {
    device = await prisma.device.create({
      data: {
        name: DEVICE_NAME,
        locationLat: 45.523,
        locationLng: -122.676,
        // Placeholder only — this device is for local/demo use, not a real
        // Pi in the field, so a real hashed key isn't needed here.
        apiKeyHash: "demo-seed-device-no-auth",
      },
    });
    console.log(`Created device ${device.deviceId} (${device.name})`);
  } else {
    console.log(`Reusing existing device ${device.deviceId} (${device.name})`);
  }

  const speciesRows = await Promise.all(
    SPECIES.map((s) =>
      prisma.species.upsert({
        where: { scientificName: s.scientificName },
        update: {},
        create: s,
      })
    )
  );

  const now = Date.now();
  let created = 0;

  for (let h = HOURS_OF_HISTORY; h >= 0; h--) {
    // A handful of detections per hour, skewed toward dawn/dusk like a
    // real dawn-chorus pattern, with a couple of quiet hours mixed in.
    const hourOfDay = new Date(now - h * 3600_000).getHours();
    const isActiveHour = hourOfDay >= 5 && hourOfDay <= 9 || (hourOfDay >= 17 && hourOfDay <= 20);
    const eventsThisHour = isActiveHour ? Math.round(rand(3, 7)) : Math.round(rand(0, 2));

    for (let i = 0; i < eventsThisHour; i++) {
      const timestamp = new Date(now - h * 3600_000 + i * (3600_000 / (eventsThisHour + 1)));
      const eventId = seededEventId(h * 10 + i);

      const existing = await prisma.event.findUnique({ where: { eventId }, select: { eventId: true } });
      if (existing) continue;

      const primary = speciesRows[Math.floor(Math.random() * speciesRows.length)];
      const secondary = Math.random() > 0.6 ? speciesRows[Math.floor(Math.random() * speciesRows.length)] : null;
      const {
        biologicalActivityRatio,
        birdActivityRatio,
        anthropogenicNoiseRatio,
        biologicalHealthScore,
      } = habitatMetrics(secondary ? 2 : 1, isActiveHour);

      await prisma.event.create({
        data: {
          eventId,
          deviceId: device.deviceId,
          timestampUtc: timestamp,
          segmentDurationSec: 3.0,
          topPrediction: primary?.scientificName,
          inferenceLatencyMs: Math.round(rand(80, 260)),
          cpuUsagePct: rand(15, 55),
          memoryUsageMb: rand(180, 320),
          batteryPct: Math.max(20, 100 - h * 0.9 + rand(-3, 3)),
          powerSource: "solar+battery",
          biologicalActivityRatio,
          birdActivityRatio,
          anthropogenicNoiseRatio,
          biologicalHealthScore,
          detections: {
            create: [
              { speciesId: primary!.speciesId, confidence: rand(0.72, 0.98) },
              ...(secondary ? [{ speciesId: secondary?.speciesId, confidence: rand(0.4, 0.7) }] : []),
            ],
          },
        },
      });
      created++;
    }
  }

  console.log(`Seed complete: ${created} new events created for ${device.name}.`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());