-- CreateTable
CREATE TABLE "devices" (
    "device_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "location_lat" DOUBLE PRECISION,
    "location_lng" DOUBLE PRECISION,
    "api_key_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("device_id")
);

-- CreateTable
CREATE TABLE "species" (
    "species_id" SERIAL NOT NULL,
    "common_name" TEXT NOT NULL,
    "scientific_name" TEXT NOT NULL,

    CONSTRAINT "species_pkey" PRIMARY KEY ("species_id")
);

-- CreateTable
CREATE TABLE "events" (
    "event_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "timestamp_utc" TIMESTAMPTZ NOT NULL,
    "segment_duration_sec" DOUBLE PRECISION NOT NULL,
    "clip_url" TEXT,
    "top_prediction" TEXT,
    "inference_latency_ms" INTEGER,
    "cpu_usage_pct" DOUBLE PRECISION,
    "memory_usage_mb" DOUBLE PRECISION,
    "battery_pct" DOUBLE PRECISION,
    "power_source" TEXT,
    "biological_activity_ratio" DOUBLE PRECISION,
    "bird_activity_ratio" DOUBLE PRECISION,
    "anthropogenic_noise_ratio" DOUBLE PRECISION,
    "biological_health_score" DOUBLE PRECISION,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "events_pkey" PRIMARY KEY ("event_id")
);

-- CreateTable
CREATE TABLE "detections" (
    "id" BIGSERIAL NOT NULL,
    "event_id" UUID NOT NULL,
    "species_id" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "detections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "species_scientific_name_key" ON "species"("scientific_name");

-- CreateIndex
CREATE INDEX "idx_events_device_time" ON "events"("device_id", "timestamp_utc");

-- CreateIndex
CREATE INDEX "idx_detections_event" ON "detections"("event_id");

-- CreateIndex
CREATE INDEX "idx_detections_species" ON "detections"("species_id");

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("device_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detections" ADD CONSTRAINT "detections_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("event_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detections" ADD CONSTRAINT "detections_species_id_fkey" FOREIGN KEY ("species_id") REFERENCES "species"("species_id") ON DELETE RESTRICT ON UPDATE CASCADE;
