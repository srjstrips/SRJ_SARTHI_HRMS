-- Legacy import: add tracking columns for the old-PHP → new-Postgres migration,
-- and loosen EmployeeProfile for incomplete legacy records.

-- Company
ALTER TABLE "Company" ADD COLUMN "legacyId" INTEGER;
CREATE UNIQUE INDEX "Company_legacyId_key" ON "Company"("legacyId");

-- Department
ALTER TABLE "Department" ADD COLUMN "legacyId" INTEGER;
CREATE UNIQUE INDEX "Department_legacyId_key" ON "Department"("legacyId");

-- Designation
ALTER TABLE "Designation" ADD COLUMN "legacyId" INTEGER;
CREATE UNIQUE INDEX "Designation_legacyId_key" ON "Designation"("legacyId");

-- User
ALTER TABLE "User" ADD COLUMN "legacyPasswordHash" TEXT;
ALTER TABLE "User" ADD COLUMN "legacyId" INTEGER;
CREATE UNIQUE INDEX "User_legacyId_key" ON "User"("legacyId");

-- EmployeeProfile: loosen required fields and drop uniqueness we can't guarantee
-- from the legacy dump, and add additional columns from the old HR record.
ALTER TABLE "EmployeeProfile" ALTER COLUMN "lastName" DROP NOT NULL;
ALTER TABLE "EmployeeProfile" ALTER COLUMN "contactNumber" DROP NOT NULL;

DROP INDEX IF EXISTS "EmployeeProfile_contactNumber_key";
DROP INDEX IF EXISTS "EmployeeProfile_employeeId_key";

ALTER TABLE "EmployeeProfile" ADD COLUMN "dob" TIMESTAMP(3);
ALTER TABLE "EmployeeProfile" ADD COLUMN "dol" TIMESTAMP(3);
ALTER TABLE "EmployeeProfile" ADD COLUMN "fatherName" TEXT;
ALTER TABLE "EmployeeProfile" ADD COLUMN "panCard" TEXT;
ALTER TABLE "EmployeeProfile" ADD COLUMN "uanNumber" TEXT;
ALTER TABLE "EmployeeProfile" ADD COLUMN "esicNumber" TEXT;
ALTER TABLE "EmployeeProfile" ADD COLUMN "experienceYears" INTEGER;
ALTER TABLE "EmployeeProfile" ADD COLUMN "locationAddress" TEXT;
