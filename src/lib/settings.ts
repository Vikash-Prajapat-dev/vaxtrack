import { z } from "zod";

export const clinicSettingsSchema = z.object({
  graceDays: z.number().int().min(0).max(90),
  stockTracking: z.boolean(),
  lowStockThreshold: z.number().int().min(0).max(10_000),
  nearExpiryDays: z.number().int().min(1).max(365),
  /** Wait before repeating an invalid dose that has no minimum gap of its own. */
  repeatGapDays: z.number().int().min(0).max(365),
});

export type ClinicSettings = z.infer<typeof clinicSettingsSchema>;

export const defaultSettings: ClinicSettings = {
  graceDays: 7,
  stockTracking: true,
  lowStockThreshold: 10,
  nearExpiryDays: 30,
  repeatGapDays: 28,
};

/** Reads stored settings, falling back to the default for any bad or missing key. */
export function readSettings(stored: unknown): ClinicSettings {
  const source = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const result: Record<string, unknown> = { ...defaultSettings };
  for (const [key, schema] of Object.entries(clinicSettingsSchema.shape)) {
    const parsed = schema.safeParse(source[key]);
    if (parsed.success) result[key] = parsed.data;
  }
  return result as ClinicSettings;
}
