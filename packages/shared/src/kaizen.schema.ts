import { z } from "zod";

export const KaizenCategory = z.enum([
  "cost_reduction",
  "process_improvement",
  "safety_enhancement",
  "quality_improvement",
  "other",
]);

export const KaizenBenefit = z.enum([
  "cost_savings",
  "increased_efficiency",
  "improved_safety",
  "enhanced_quality",
  "other",
]);

export const KaizenCreateSchema = z.object({
  categories: z.array(KaizenCategory).min(1),
  categoryOther: z.string().max(200).optional(),
  benefits: z.array(KaizenBenefit).min(1),
  benefitOther: z.string().max(200).optional(),
  ideaTitle: z.string().min(3).max(500),
  descriptionOfIdea: z.string().min(10).max(8000),
  benefitsDetails: z.string().min(3).max(4000),
  supportingDataNote: z.string().max(4000).optional(),
  implementationSuggestions: z.string().min(10).max(8000),
  additionalComments: z.string().max(4000).optional(),
  signatureName: z.string().min(1).max(120),
  submittedDate: z.string(),
  contactNumber: z.string().regex(/^\d{10}$/),
  isOriginal: z.boolean(),
  teamVisibility: z.enum(["private", "team", "public"]).default("team"),
});
export type KaizenCreateInput = z.infer<typeof KaizenCreateSchema>;
