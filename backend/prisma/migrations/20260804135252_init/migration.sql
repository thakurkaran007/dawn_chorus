-- AlterTable
ALTER TABLE "events" ADD COLUMN     "anthropogenic_noise_ratio" DOUBLE PRECISION,
ADD COLUMN     "biological_activity_ratio" DOUBLE PRECISION,
ADD COLUMN     "biological_health_score" DOUBLE PRECISION,
ADD COLUMN     "bird_activity_ratio" DOUBLE PRECISION,
ADD COLUMN     "clip_url" TEXT;
