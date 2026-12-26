-- Leave quotas move from a flat 12/10/15 for everyone to Super Admin/HR
-- assigning quotas per department + designation. Column defaults change to 0,
-- AND every existing LeaveBalance row is reset to 0/0/0 (owner decision,
-- 2026-12-26) -- days must be re-granted via quota rules or per-user override.
ALTER TABLE "LeaveBalance" ALTER COLUMN "casual" SET DEFAULT 0;
ALTER TABLE "LeaveBalance" ALTER COLUMN "sick" SET DEFAULT 0;
ALTER TABLE "LeaveBalance" ALTER COLUMN "earned" SET DEFAULT 0;

UPDATE "LeaveBalance" SET "casual" = 0, "sick" = 0, "earned" = 0;

ALTER TABLE "LeaveQuotaRule" ALTER COLUMN "casual" SET DEFAULT 0;
ALTER TABLE "LeaveQuotaRule" ALTER COLUMN "sick" SET DEFAULT 0;
ALTER TABLE "LeaveQuotaRule" ALTER COLUMN "earned" SET DEFAULT 0;
