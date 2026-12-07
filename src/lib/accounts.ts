import { z } from "zod";
import { PRIVACY_VERSION } from "@/lib/privacy-version";

const email = z
  .string({ error: "Please enter your email" })
  .trim()
  .toLowerCase()
  .pipe(z.email("Please enter a valid email address").max(200));

export const nameSchema = z
  .string({ error: "Please enter your name" })
  .trim()
  .min(1, "Please enter your name")
  .max(100, "Name must be 100 characters or fewer");

export const passwordSchema = z
  .string({ error: "Please choose a password" })
  .min(8, "Use at least 8 characters")
  .max(200, "Use 200 characters or fewer");

export const signupSchema = z.object({
  name: nameSchema,
  email,
  password: passwordSchema,
  /** Hidden honeypot field; people leave it empty. */
  website: z.string().max(200).optional(),
  /** The privacy notice version the host accepted. */
  privacyConsent: z.literal(PRIVACY_VERSION, {
    error: "Please accept the privacy notice to continue",
  }),
});

export const loginSchema = z.object({
  email,
  password: z
    .string({ error: "Please enter your password" })
    .min(1, "Please enter your password")
    .max(200),
});

/** Only same-site paths are allowed after login, never another origin. */
export function safeNextPath(next: string | null | undefined): string {
  return next &&
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.startsWith("/\\")
    ? next
    : "/dashboard";
}
