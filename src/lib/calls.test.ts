import { describe, expect, it } from "vitest";
import { callState } from "./calls";

const call = (nextFollowUp: string | null) => ({ on: "2026-03-01", nextFollowUp });

describe("callState", () => {
  it("starts as not called", () => {
    expect(callState(null, null, "2026-03-05")).toBe("NOT_CALLED");
  });

  it("waits until the follow-up date, then asks for a call", () => {
    expect(callState(call("2026-03-10"), null, "2026-03-09")).toBe("WAITING");
    expect(callState(call("2026-03-10"), null, "2026-03-10")).toBe("FOLLOW_UP");
  });

  it("remembers a call with no follow-up date", () => {
    expect(callState(call(null), null, "2026-03-05")).toBe("CALLED");
  });

  it("forgets a call once the child has been in for a dose", () => {
    expect(callState(call("2026-03-10"), "2026-03-01", "2026-04-01")).toBe("NOT_CALLED");
    expect(callState(call("2026-03-10"), "2026-02-28", "2026-04-01")).toBe("FOLLOW_UP");
  });
});
