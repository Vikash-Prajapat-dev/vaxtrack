// Zod schemas shared by the API routes.
import { z } from "zod";
import { CALL_OUTCOMES } from "./calls";
import { clinicSettingsSchema } from "./settings";
import { WASTE_REASONS } from "./stock";

export const ROLES = ["ADMIN", "DOCTOR", "NURSE", "DESK"] as const;

/** Accepts "+91 98765-43210" and stores "9876543210". */
export function normalisePhone(value: string): string {
  const digits = value.replace(/[\s\-()]/g, "");
  return digits.replace(/^\+91/, "");
}

export const phoneSchema = z
  .string()
  .transform(normalisePhone)
  .pipe(z.string().regex(/^\d{10}$/, "Phone must be 10 digits"));

// bcrypt ignores everything after 72 bytes, so longer passwords are refused.
export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .refine((p) => new TextEncoder().encode(p).length <= 72, "Password is too long");

const name = z.string().trim().min(1).max(100);

export const createUserSchema = z.object({
  name,
  phone: phoneSchema,
  password: passwordSchema,
  role: z.enum(ROLES),
});

export const updateUserSchema = z
  .object({
    name,
    role: z.enum(ROLES),
    active: z.boolean(),
    password: passwordSchema,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to change");

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});

export const clinicSchema = z.object({
  name,
  address: z.string().trim().min(1).max(300),
  phone: z.string().trim().min(3).max(20),
  settings: clinicSettingsSchema,
});

export const createVaccineSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{1,16}$/, "Code: up to 16 letters, digits or _"),
  name,
  route: name,
  notes: z.string().trim().max(500).optional(),
});

export const updateVaccineSchema = createVaccineSchema.omit({ code: true });

const calendarDate = z.iso.date();

export const createBatchSchema = z.object({
  vaccineId: z.string().min(1),
  batchNo: z.string().trim().min(1).max(50),
  expiry: calendarDate,
  qtyReceived: z.number().int().min(1).max(100_000),
});

export const wastageSchema = z
  .object({
    qty: z.number().int().min(1).max(100_000),
    reason: z.enum(WASTE_REASONS),
    note: z.string().trim().max(500).nullish(),
  })
  .refine((w) => w.reason !== "OTHER" || (w.note?.length ?? 0) >= 3, {
    path: ["note"],
    message: "Say what happened",
  });

export const anonymiseSchema = z.object({
  childId: z.string().min(1),
  confirmRegNo: z.string().min(1).max(30),
});

export const importScheduleSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("seed"), apply: z.boolean() }),
  z.object({ source: z.literal("csv"), csv: z.string().min(1).max(100_000), apply: z.boolean() }),
]);

export const SEXES = ["MALE", "FEMALE", "OTHER"] as const;
export const CHILD_STATUSES = ["ACTIVE", "MOVED", "DECEASED", "OPTED_OUT"] as const;
export const SEVERITIES = ["MILD", "MODERATE", "SEVERE"] as const;
export const SITES = [
  "Left thigh",
  "Right thigh",
  "Left upper arm",
  "Right upper arm",
  "Oral",
  "Not known",
] as const;

/** Changes when the wording of the consent notice changes (messages/*.json). */
export const CONSENT_NOTICE_VERSION = "2026-12-v1";

const childFields = z.object({
  name,
  dob: calendarDate,
  sex: z.enum(SEXES),
  guardianName: name,
  guardianPhone: phoneSchema,
  area: name,
  abhaNumber: z
    .string()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^(\d{14})?$/, "ABHA number must be 14 digits"))
    .transform((v) => v || null)
    .nullish(),
  birthWeightGrams: z.number().int().min(300).max(7000).nullish(),
});

export const createChildSchema = childFields.extend({
  consent: z.literal(true, "The guardian's consent is needed"),
});

export const updateChildSchema = childFields
  .partial()
  .extend({ id: z.string().min(1), status: z.enum(CHILD_STATUSES).optional() });

const doseFields = {
  scheduleRowId: z.string().min(1),
  givenOn: calendarDate,
  batchId: z.string().min(1).nullish(),
  site: z.enum(SITES),
  notes: z.string().trim().max(500).nullish(),
  givenElsewhere: z.boolean().default(false),
};

export const recordDoseSchema = z.object(doseFields);

const reason = z.string().trim().min(3, "Give a reason").max(500);

export const correctDoseSchema = z.discriminatedUnion("cancel", [
  z.object({ cancel: z.literal(true), reason }),
  z.object({ cancel: z.literal(false), reason, ...doseFields }),
]);

/** Empty strings from a query string or form count as "not given". */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === "" || v === null ? undefined : v), schema.optional());

export const dueFilterSchema = z.object({
  from: optional(calendarDate),
  to: optional(calendarDate),
  vaccine: optional(z.string().max(16)),
  area: optional(z.string().max(100)),
});

export const callSchema = z
  .object({
    childId: z.string().min(1),
    outcome: z.enum(CALL_OUTCOMES),
    nextFollowUp: optional(calendarDate),
    note: z.string().trim().max(500).nullish(),
  })
  .refine((c) => c.outcome !== "WILL_COME" || c.nextFollowUp !== undefined, {
    path: ["nextFollowUp"],
    message: "Enter the date they will come",
  })
  .refine((c) => c.outcome !== "REFUSED" || (c.note?.length ?? 0) >= 3, {
    path: ["note"],
    message: "Note the reason for refusing",
  });

export const adverseEventSchema = z.object({
  description: z.string().trim().min(3).max(1000),
  severity: z.enum(SEVERITIES),
});
