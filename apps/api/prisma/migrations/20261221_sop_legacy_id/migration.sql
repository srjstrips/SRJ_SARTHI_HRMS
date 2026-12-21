ALTER TABLE "SopSubmission" ADD COLUMN "legacyId" INTEGER;
CREATE UNIQUE INDEX "SopSubmission_legacyId_key" ON "SopSubmission"("legacyId");
