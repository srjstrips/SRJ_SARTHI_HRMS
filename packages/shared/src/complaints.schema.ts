import { z } from "zod";

export const ComplaintStatus = z.enum(["open", "in_review", "resolved", "closed"]);

export const ComplaintCreateSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().min(10).max(8000),
  isAnonymous: z.boolean().default(false),
});
export type ComplaintCreateInput = z.infer<typeof ComplaintCreateSchema>;

export const ComplaintStatusSchema = z.object({
  status: ComplaintStatus,
});
