// Made-up sign-ins that exist only in the end-to-end test database.
export const PASSWORD = "e2e-only-password";

export const ACCOUNTS = {
  desk: { name: "E2E Desk", phone: "9000000001", role: "DESK" },
  nurse: { name: "E2E Nurse", phone: "9000000002", role: "NURSE" },
} as const;
