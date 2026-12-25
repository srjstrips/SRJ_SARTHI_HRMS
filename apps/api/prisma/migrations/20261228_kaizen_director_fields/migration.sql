-- Kaizen director-review fields were in schema.prisma but never migrated,
-- so a director approving a kaizen failed. Safe to re-run (IF NOT EXISTS / guarded).
ALTER TABLE "KaizenSubmission" ADD COLUMN IF NOT EXISTS "directorDecidedAt" TIMESTAMP(3);
ALTER TABLE "KaizenSubmission" ADD COLUMN IF NOT EXISTS "directorId" INTEGER;
ALTER TABLE "KaizenSubmission" ADD COLUMN IF NOT EXISTS "directorRemark" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'KaizenSubmission_hodId_fkey') THEN
    ALTER TABLE "KaizenSubmission" ADD CONSTRAINT "KaizenSubmission_hodId_fkey"
      FOREIGN KEY ("hodId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'KaizenSubmission_directorId_fkey') THEN
    ALTER TABLE "KaizenSubmission" ADD CONSTRAINT "KaizenSubmission_directorId_fkey"
      FOREIGN KEY ("directorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
