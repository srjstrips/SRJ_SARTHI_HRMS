import { z } from "zod";

export const TaskPriority = z.enum(["low", "medium", "high"]);
export const TaskStatus = z.enum(["pending", "in_progress", "completed", "cancelled"]);

export const TaskCreateSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(4000).optional(),
  assignedToId: z.number().int().positive(),
  dueDate: z.string().optional(),
  priority: TaskPriority.default("medium"),
});
export type TaskCreateInput = z.infer<typeof TaskCreateSchema>;

export const TaskUpdateSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(4000).optional(),
  dueDate: z.string().nullable().optional(),
  priority: TaskPriority.optional(),
  status: TaskStatus.optional(),
});
export type TaskUpdateInput = z.infer<typeof TaskUpdateSchema>;
