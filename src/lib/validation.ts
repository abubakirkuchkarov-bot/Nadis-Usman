import { z } from "zod";
import { normalizePhone } from "./phone";

const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => z.string().trim().min(1, "REQUIRED").max(max, "TOO_LONG");

export const phoneSchema = z
  .string()
  .trim()
  .min(1, "REQUIRED")
  .transform((v, ctx) => {
    const n = normalizePhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "INVALID_PHONE" });
      return z.NEVER;
    }
    return n;
  });

export const checkoutSchema = z.object({
  firstName: required(60),
  lastName: required(60),
  phone: phoneSchema,
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("INVALID_EMAIL").max(120)]).optional(),
  country: z.string().trim().length(2, "REQUIRED").toUpperCase(),
  region: required(100),
  city: required(100),
  district: text(100).default(""),
  street: required(160),
  house: required(40),
  apartment: text(40).default(""),
  postalCode: text(20).default(""),
  landmark: text(200).default(""),
  comment: text(1000).default(""),
  promoCode: text(40).optional(),
  bonusToUse: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
  marketingConsent: z.boolean().optional(),
  locale: z.enum(["ru", "uz", "en"]).default("ru"),
  utm: z
    .object({ source: text(100).optional(), medium: text(100).optional(), campaign: text(100).optional(), content: text(100).optional(), term: text(100).optional() })
    .optional(),
});
export type CheckoutInput = z.input<typeof checkoutSchema>;

export const cartLineSchema = z.object({
  variantId: z.string().min(1).max(40),
  quantity: z.coerce.number().int().min(1).max(99),
});

export const registerSchema = z.object({
  firstName: required(60),
  lastName: text(60).default(""),
  phone: phoneSchema,
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("INVALID_EMAIL")]).optional(),
  password: z.string().min(10, "PASSWORD_WEAK").max(200).regex(/\d/, "PASSWORD_WEAK").regex(/[^\d\s]/, "PASSWORD_WEAK"),
  marketingConsent: z.boolean().default(false),
  locale: z.enum(["ru", "uz", "en"]).default("ru"),
});

export const loginSchema = z.object({ login: required(120), password: z.string().min(1).max(200) });

/** Flattens zod issues into { field: code } for form display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message && /^[A-Z_]+$/.test(issue.message) ? issue.message : issue.code === "too_small" ? "REQUIRED" : "INVALID";
  }
  return out;
}
