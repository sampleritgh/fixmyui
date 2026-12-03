import { describe, expect, it } from "vitest";
import { accessibilityScore, performanceScore, seoScore } from "./score.js";

describe("accessibilityScore", () => {
  it("is 100 when there are no violations", () => {
    expect(accessibilityScore([])).toBe(100);
  });

  it("penalises critical issues more than minor ones", () => {
    const critical = accessibilityScore([{ impact: "critical", nodeCount: 1 }]);
    const minor = accessibilityScore([{ impact: "minor", nodeCount: 1 }]);
    expect(critical).toBeLessThan(minor);
  });

  it("never goes below 0", () => {
    const many = Array.from({ length: 50 }, () => ({ impact: "critical" as const, nodeCount: 20 }));
    expect(accessibilityScore(many)).toBe(0);
  });
});

describe("performanceScore", () => {
  it("gives a fast page a high score", () => {
    expect(
      performanceScore({ ttfbMs: 200, domContentLoadedMs: 800, loadMs: 1200, lcpMs: 1500, transferKb: 400, requests: 20 }),
    ).toBe(100);
  });

  it("gives a slow page a low score", () => {
    const score = performanceScore({ ttfbMs: 3000, domContentLoadedMs: 7000, loadMs: 12000, lcpMs: 9000, transferKb: 9000, requests: 200 });
    expect(score).toBeLessThanOrEqual(30);
  });
});

describe("seoScore", () => {
  it("is 100 when every check passes", () => {
    expect(
      seoScore({ hasTitle: true, hasMetaDescription: true, h1Count: 1, hasLang: true, hasCanonical: true, hasViewport: true }),
    ).toBe(100);
  });

  it("drops when the meta description and h1 are missing", () => {
    expect(
      seoScore({ hasTitle: true, hasMetaDescription: false, h1Count: 0, hasLang: true, hasCanonical: true, hasViewport: true }),
    ).toBe(65);
  });
});
