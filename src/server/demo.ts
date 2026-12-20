import { isDemo } from "@/lib/demo";
import { ApiError } from "./errors";

/** One visitor must not be able to lock the others out of the demo. */
export function refuseInDemo(): void {
  if (isDemo()) throw new ApiError(403, "DEMO_BLOCKED", "Switched off in the demo");
}
