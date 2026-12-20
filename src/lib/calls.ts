// Where a child stands on the call list. Pure; dates are "YYYY-MM-DD".

export const CALL_OUTCOMES = [
  "REACHED",
  "WILL_COME",
  "WRONG_NUMBER",
  "MOVED_AWAY",
  "REFUSED",
] as const;

export type CallOutcome = (typeof CALL_OUTCOMES)[number];

/** In the order the list shows them. */
export const CALL_STATES = ["FOLLOW_UP", "NOT_CALLED", "CALLED", "WAITING"] as const;

export type CallState = (typeof CALL_STATES)[number];

/**
 * `lastDoseOn` is the child's newest recorded dose: a visit on or after the day
 * of a call settles that call, so an old promise does not follow the child
 * around.
 */
export function callState(
  lastCall: { on: string; nextFollowUp: string | null } | null,
  lastDoseOn: string | null,
  today: string,
): CallState {
  if (!lastCall || (lastDoseOn !== null && lastDoseOn >= lastCall.on)) return "NOT_CALLED";
  if (lastCall.nextFollowUp === null) return "CALLED";
  return lastCall.nextFollowUp > today ? "WAITING" : "FOLLOW_UP";
}
