import { z } from "zod";

export const RoleEnum = z.enum(["super_admin", "director", "hr", "hod", "employee"]);

export const NoticeCreateSchema = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(8000),
  targetRole: RoleEnum.optional(),
  targetDeptId: z.number().int().positive().optional(),
  expiresAt: z.string().optional(),
});
export type NoticeCreateInput = z.infer<typeof NoticeCreateSchema>;

export const NoticeUpdateSchema = NoticeCreateSchema.partial();
export type NoticeUpdateInput = z.infer<typeof NoticeUpdateSchema>;
