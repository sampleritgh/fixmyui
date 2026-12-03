import { describe, expect, it } from "vitest";
import { parseFix } from "./generateFix.js";

describe("parseFix", () => {
  it("reads a clean JSON reply", () => {
    const fix = parseFix('{"explanation":"Add alt text.","fixedCode":"<img src=\\"a.png\\" alt=\\"Logo\\">"}');
    expect(fix.explanation).toBe("Add alt text.");
    expect(fix.fixedCode).toContain('alt="Logo"');
  });

  it("ignores text around the JSON", () => {
    const fix = parseFix('Here you go:\n{"explanation":"x","fixedCode":"y"}\nThanks');
    expect(fix).toEqual({ explanation: "x", fixedCode: "y" });
  });

  it("throws when fields are missing", () => {
    expect(() => parseFix('{"explanation":"only this"}')).toThrow();
  });
});
