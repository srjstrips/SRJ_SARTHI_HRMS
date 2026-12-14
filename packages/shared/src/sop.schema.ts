import { z } from "zod";

export const SopStatus = {
  DRAFT: "draft",
  SUBMITTED: "submitted",
  REVIEWED: "reviewed",
  APPROVED: "approved",
  HOD_REJECTED: "hod_rejected",
  DIRECTOR_REJECTED: "director_rejected",
} as const;
export type SopStatus = (typeof SopStatus)[keyof typeof SopStatus];

export const SopCreateSchema = z.object({
  title: z.string().min(3).max(500),
  sopDepartment: z.string().min(1).max(120),
  sopNo: z.string().min(1).max(60),
  issueNo: z.string().max(30).optional(),
  revisionNo: z.string().max(30).optional(),
  issueDate: z.string().optional(),
  reviewDate: z.string().optional(),
  effectiveDate: z.string().optional(),
  purposeObjective: z.string().min(1),
  scopeText: z.string().min(1),
  definitions: z
    .array(z.object({ term: z.string(), meaning: z.string() }))
    .optional(),
  raci: z
    .array(
      z.object({
        activity: z.string(),
        responsible: z.string(),
        accountable: z.string(),
        consulted: z.string(),
        informed: z.string(),
      }),
    )
    .optional(),
  procedure: z
    .array(
      z.object({
        srNo: z.number(),
        what: z.string(),
        why: z.string(),
        who: z.string(),
        when: z.string(),
        where: z.string(),
        how: z.string(),
        tools: z.string(),
      }),
    )
    .optional(),
  flowchartText: z.string().optional(),
  referenceStandard: z.string().optional(),
});
export type SopCreateInput = z.infer<typeof SopCreateSchema>;
