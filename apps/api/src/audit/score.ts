export type Impact = "critical" | "serious" | "moderate" | "minor";

export interface ViolationSummary {
  impact: Impact | null;
  nodeCount: number;
}

export interface PerfMetrics {
  ttfbMs: number | null;
  domContentLoadedMs: number | null;
  loadMs: number | null;
  lcpMs: number | null;
  transferKb: number;
  requests: number;
}

export interface SeoChecks {
  hasTitle: boolean;
  hasMetaDescription: boolean;
  h1Count: number;
  hasLang: boolean;
  hasCanonical: boolean;
  hasViewport: boolean;
}

const IMPACT_WEIGHT: Record<Impact, number> = { critical: 10, serious: 6, moderate: 3, minor: 1 };

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** 100 minus a penalty per failed rule (by severity) plus a small penalty per extra failing element. */
export function accessibilityScore(violations: ViolationSummary[]): number {
  let penalty = 0;
  for (const v of violations) {
    const weight = IMPACT_WEIGHT[v.impact ?? "minor"];
    penalty += weight + Math.min(5, Math.max(0, v.nodeCount - 1) * 0.5);
  }
  return clamp(100 - penalty);
}

/** Linear score between a "good" and a "poor" threshold (same idea Lighthouse uses). */
function band(value: number | null, good: number, poor: number): number {
  if (value === null) return 70;
  if (value <= good) return 100;
  if (value >= poor) return 30;
  return 100 - ((value - good) / (poor - good)) * 70;
}

export function performanceScore(p: PerfMetrics): number {
  const lcp = band(p.lcpMs, 2500, 4000);
  const ttfb = band(p.ttfbMs, 800, 1800);
  const load = band(p.loadMs, 3000, 8000);
  const weight = band(p.transferKb, 1600, 5000);
  return clamp(lcp * 0.4 + ttfb * 0.2 + load * 0.25 + weight * 0.15);
}

export function seoScore(s: SeoChecks): number {
  let score = 0;
  if (s.hasTitle) score += 25;
  if (s.hasMetaDescription) score += 20;
  if (s.h1Count === 1) score += 15;
  else if (s.h1Count > 1) score += 8;
  if (s.hasLang) score += 15;
  if (s.hasCanonical) score += 10;
  if (s.hasViewport) score += 15;
  return clamp(score);
}
