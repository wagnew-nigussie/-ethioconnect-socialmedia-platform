import { z } from "zod";
const commonPasswords = new Set([
  "password", "12345678", "qwerty123", "letmein1", "welcome1",
  "admin123", "iloveyou", "monkey123", "dragon123", "football1",
]);
export const registerSchema = z.object({
  email: z.string().email().max(254),
  fullName: z.string().min(2).max(100),
  username: z
    .string()
    .min(3)
    .max(30)
    .regex(/^[A-Za-z][A-Za-z0-9_]*$/, "Username must start with a letter and contain only letters, digits, or underscores"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .refine((v) => /[a-z]/.test(v), "Must contain a lowercase letter")
    .refine((v) => /[A-Z]/.test(v), "Must contain an uppercase letter")
    .refine((v) => /[0-9]/.test(v), "Must contain a digit")
    .refine((v) => !commonPasswords.has(v.toLowerCase()), "Password is too common"),
  acceptTerms: z.literal(true, {
  message: "You must accept the Terms of Service and Privacy Policy",
  }),
});

export type RegisterInput = z.infer<typeof registerSchema>;