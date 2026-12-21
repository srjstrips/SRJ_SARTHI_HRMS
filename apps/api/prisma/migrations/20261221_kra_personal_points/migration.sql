-- AlterTable
ALTER TABLE "KraPoint" ADD COLUMN     "legacyKey" TEXT,
ADD COLUMN     "matrix" TEXT,
ADD COLUMN     "pointNo" INTEGER,
ADD COLUMN     "target" TEXT,
ADD COLUMN     "userId" INTEGER;

-- AlterTable
ALTER TABLE "SelfRating" ADD COLUMN     "comments" TEXT,
ADD COLUMN     "legacyId" INTEGER,
ADD COLUMN     "timeline" TEXT;

-- AlterTable
ALTER TABLE "HodKraSelfRating" ADD COLUMN     "achieved" TEXT,
ADD COLUMN     "comments" TEXT,
ADD COLUMN     "directorComments" TEXT,
ADD COLUMN     "legacyId" INTEGER,
ADD COLUMN     "timeline" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "KraPoint_legacyKey_key" ON "KraPoint"("legacyKey");

-- CreateIndex
CREATE INDEX "KraPoint_userId_idx" ON "KraPoint"("userId");

-- AddForeignKey
ALTER TABLE "KraPoint" ADD CONSTRAINT "KraPoint_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

