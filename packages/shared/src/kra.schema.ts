import { z } from "zod";

// YYYY-MM
export const RatingMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const SelfRatingSchema = z.object({
  kraPointId: z.number().int().positive(),
  ratingMonth: RatingMonthSchema,
  achievement: z.string().max(4000).optional(),
  selfRating: z.number().min(0).max(100),
});
export type SelfRatingInput = z.infer<typeof SelfRatingSchema>;

export const HodRatingSchema = z.object({
  empUserId: z.number().int().positive(),
  kraPointId: z.number().int().positive(),
  ratingMonth: RatingMonthSchema,
  hodRating: z.number().min(0).max(100),
  hodRemark: z.string().max(2000).optional(),
});
export type HodRatingInput = z.infer<typeof HodRatingSchema>;

export const DirectorRatingSchema = z.object({
  hodUserId: z.number().int().positive(),
  ratingMonth: RatingMonthSchema,
  selfPercentage: z.number().min(0).max(100).optional(),
  directorPercentage: z.number().min(0).max(100),
  remark: z.string().max(2000).optional(),
});
export type DirectorRatingInput = z.infer<typeof DirectorRatingSchema>;

export const KraPointCreateSchema = z.object({
  role: z.enum(["super_admin", "director", "hr", "hod", "employee"]),
  departmentId: z.number().int().positive().optional(),
  pointText: z.string().min(3).max(500),
  weight: z.number().min(0).max(100).default(1),
});

export const KRA_WINDOW_MONTHS = 6;

export function ratingBucket(pct: number): "excellent" | "good" | "needs_work" {
  if (pct >= 80) return "excellent";
  if (pct >= 60) return "good";
  return "needs_work";
}

export function currentMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** Returns true if the YYYY-MM is still within the edit grace window (current month + 7 days). */
export function isMonthEditable(ratingMonth: string, now: Date = new Date()): boolean {
  const [y, m] = ratingMonth.split("-").map(Number);
  // Last day of (y,m) at 23:59:59
  const lastDay = new Date(y, m, 0, 23, 59, 59);
  const graceEnd = new Date(lastDay.getTime() + 7 * 24 * 3600 * 1000);
  return now <= graceEnd;
}
