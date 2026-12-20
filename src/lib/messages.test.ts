// Every screen string exists in both languages.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import hi from "../../messages/hi.json";
import { VALIDATION_KEYS } from "./validation-messages";

type Tree = { [key: string]: string | Tree };

function flat(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "object" ? flat(value, `${prefix}${key}.`) : [[prefix + key, value]],
  );
}

/** The {placeholders} a message needs filled in. */
function placeholders(message: string): string[] {
  return [...message.matchAll(/\{(\w+)[},]/g)].map((m) => m[1]!).sort();
}

const english = new Map(flat(en));
const hindi = new Map(flat(hi));
const source = (file: string) => readFileSync(path.join("src", file), "utf8");

describe("messages", () => {
  it("has the same keys in English and Hindi", () => {
    expect([...hindi.keys()].sort()).toEqual([...english.keys()].sort());
  });

  it("needs the same values filled in", () => {
    for (const [key, message] of english) {
      expect(placeholders(hindi.get(key)!), key).toEqual(placeholders(message));
    }
  });

  it("is in Devanagari, apart from the name and a bare format", () => {
    const untranslated = [...hindi].filter(([, message]) => !/[\u0900-\u097F]/.test(message));
    expect(untranslated.map(([key]) => key).sort()).toEqual(["app.name", "calls.last"]);
  });

  it("covers every API error code", () => {
    const codes = readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file))
      .flatMap((file) => [...source(file).matchAll(/ApiError\(\d+, "([A-Z_]+)"/g)].map((m) => m[1]!));
    expect(codes.length).toBeGreaterThan(10);
    for (const code of codes) expect(en.errors, code).toHaveProperty(code);
  });

  it("covers every message written in validation.ts", () => {
    const validation = source("lib/validation.ts");
    for (const [message, key] of Object.entries(VALIDATION_KEYS)) {
      expect(validation, message).toContain(message);
      expect(en.validation).toHaveProperty(key);
    }
  });
});
