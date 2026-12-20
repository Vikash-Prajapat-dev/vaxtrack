// Demo mode: the public copy of the app, with invented data only.

export const isDemo = () => process.env.DEMO_MODE === "true";

/** Published on the demo's sign-in page, so these protect nothing. */
export const DEMO_PASSWORD = "demo-password-1";

export const DEMO_ACCOUNTS = [
  { role: "DOCTOR", name: "Demo Doctor", phone: "1000000001" },
  { role: "NURSE", name: "Demo Vaccinator", phone: "1000000002" },
  { role: "DESK", name: "Demo Front Desk", phone: "1000000003" },
  { role: "ADMIN", name: "Demo Admin", phone: "1000000004" },
] as const;
