import { z } from "zod";

export const SignupSchema = z
  .object({
    firstName: z.string().min(1).max(60),
    lastName: z.string().min(1).max(60),
    phone: z.string().regex(/^\d{10}$/),
    companyId: z.number().int().positive(),
    departmentId: z.number().int().positive(),
    subDepartmentId: z.number().int().positive().optional(),
    designation: z.string().min(1).max(120),
    gender: z.enum(["male", "female", "other"]),
    username: z.string().min(3).max(60).regex(/^[a-zA-Z0-9_.]+$/),
    password: z.string().min(6).max(128),
    confirmPassword: z.string().min(6).max(128),
    otp: z.string().regex(/^\d{6}$/),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export type SignupInput = z.infer<typeof SignupSchema>;
