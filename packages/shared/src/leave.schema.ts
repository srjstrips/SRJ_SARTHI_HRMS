import { z } from "zod";

export const LeaveType = z.enum(["casual", "sick", "earned", "unpaid"]);
export const LeaveStatus = z.enum([
  "pending",
  "hod_approved",
  "approved",
  "rejected",
  "cancelled",
]);

export const LeaveApplySchema = z
  .object({
    type: LeaveType,
    startDate: z.string(),
    endDate: z.string(),
    reason: z.string().min(3).max(2000),
  })
  .refine((d) => new Date(d.startDate) <= new Date(d.endDate), {
    path: ["endDate"],
    message: "End date must be on or after start date",
  });
export type LeaveApplyInput = z.infer<typeof LeaveApplySchema>;

export const LeaveDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  remark: z.string().max(1000).optional(),
});

/** Inclusive calendar-day count. Half-day support can be added later. */
export function daysBetween(start: string | Date, end: string | Date): number {
  const s = typeof start === "string" ? new Date(start) : start;
  const e = typeof end === "string" ? new Date(end) : end;
  const ms = Math.max(0, e.getTime() - s.getTime());
  return Math.floor(ms / 86400000) + 1;
}
