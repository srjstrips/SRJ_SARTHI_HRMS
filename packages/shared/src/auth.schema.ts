import { z } from "zod";

export const LoginSchema = z.object({
  username: z.string().min(3).max(60),
  password: z.string().min(6).max(128),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const OtpRequestSchema = z.object({
  phone: z.string().regex(/^\d{10}$/, "10-digit phone required"),
});

export const OtpVerifySchema = z.object({
  userId: z.number().int().positive(),
  otp: z.string().regex(/^\d{6}$/),
});

export const RefreshSchema = z.object({
  refreshToken: z.string().min(10),
});
