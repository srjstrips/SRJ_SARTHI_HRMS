-- Leave quota rules: HR configures Casual/Sick/Earned days per department + designation,
-- replacing the hardcoded 12/10/15 default for new employees.
CREATE TABLE "LeaveQuotaRule" (
    "id" SERIAL NOT NULL,
    "departmentId" INTEGER NOT NULL,
    "designation" TEXT NOT NULL,
    "casual" DECIMAL(65,30) NOT NULL DEFAULT 12,
    "sick" DECIMAL(65,30) NOT NULL DEFAULT 10,
    "earned" DECIMAL(65,30) NOT NULL DEFAULT 15,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LeaveQuotaRule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LeaveQuotaRule_departmentId_designation_key" ON "LeaveQuotaRule"("departmentId", "designation");

ALTER TABLE "LeaveQuotaRule" ADD CONSTRAINT "LeaveQuotaRule_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;
