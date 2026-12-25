-- Leave approvers: who gives the first (level 1) and final (level 2) leave approval per department
CREATE TABLE "LeaveApprover" (
    "userId" INTEGER NOT NULL,
    "departmentId" INTEGER NOT NULL,
    "level" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeaveApprover_pkey" PRIMARY KEY ("userId","departmentId","level")
);

CREATE INDEX "LeaveApprover_departmentId_level_idx" ON "LeaveApprover"("departmentId", "level");

ALTER TABLE "LeaveApprover" ADD CONSTRAINT "LeaveApprover_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveApprover" ADD CONSTRAINT "LeaveApprover_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;
