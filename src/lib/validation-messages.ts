// The messages written in validation.ts, each with a key under "validation" in
// messages/*.json so that screens can show it in Hindi.
export const VALIDATION_KEYS: Record<string, string> = {
  "Phone must be 10 digits": "phoneDigits",
  "Password must be at least 10 characters": "passwordShort",
  "Password is too long": "passwordLong",
  "Nothing to change": "nothingToChange",
  "Code: up to 16 letters, digits or _": "vaccineCode",
  "ABHA number must be 14 digits": "abha",
  "The guardian's consent is needed": "consent",
  "Give a reason": "reason",
  "Enter the date they will come": "comeDate",
  "Note the reason for refusing": "refusedReason",
  "Say what happened": "sayWhat",
};
