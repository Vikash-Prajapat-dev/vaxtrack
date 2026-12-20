// Test-only: lets the end-to-end test move the server's date forward. Loaded with
// `node --import` by playwright.config.ts and never by the app itself.
// The offset in milliseconds is read from the file named in E2E_CLOCK_FILE.
import { readFileSync } from "node:fs";

const file = process.env.E2E_CLOCK_FILE;

if (file) {
  const RealDate = Date;
  let offset = 0;
  let readAt = -Infinity;

  const now = () => {
    if (performance.now() - readAt > 100) {
      readAt = performance.now();
      try {
        offset = Number(readFileSync(file, "utf8")) || 0;
      } catch {
        offset = 0; // no file yet: real time
      }
    }
    return RealDate.now() + offset;
  };

  globalThis.Date = class extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(now());
      else super(...args);
    }
    static now() {
      return now();
    }
    // Own copies, not inherited: Next.js rebuilds Date from its own properties.
    static parse = RealDate.parse;
    static UTC = RealDate.UTC;
    // Dates made before this file ran are still dates.
    static [Symbol.hasInstance](value) {
      return value instanceof RealDate;
    }
  };
}
