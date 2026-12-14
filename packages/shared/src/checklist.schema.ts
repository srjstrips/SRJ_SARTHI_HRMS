import { z } from "zod";

export const ChecklistFrequency = z.enum(["daily", "weekly", "monthly"]);

export const ChecklistTemplateCreateSchema = z.object({
  title: z.string().min(2).max(200),
  frequency: ChecklistFrequency,
  targetRole: z.enum(["super_admin", "director", "hr", "hod", "employee"]).optional(),
  targetDeptId: z.number().int().positive().optional(),
  items: z.array(z.string().min(1).max(500)).min(1).max(100),
});
export type ChecklistTemplateCreateInput = z.infer<typeof ChecklistTemplateCreateSchema>;

export const ChecklistTickSchema = z.object({
  itemId: z.number().int().positive(),
  checked: z.boolean(),
  note: z.string().max(500).optional(),
});

/** Current period key for a template's frequency. */
export function periodKey(freq: "daily" | "weekly" | "monthly", now: Date = new Date()): string {
  if (freq === "daily") {
    return now.toISOString().slice(0, 10); // YYYY-MM-DD
  }
  if (freq === "monthly") {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }
  // ISO week number
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
