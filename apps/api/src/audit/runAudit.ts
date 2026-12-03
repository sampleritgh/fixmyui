import path from "node:path";
import axe from "axe-core";
import { launchBrowser, SKIPPED_RESOURCE_TYPES } from "./browser.js";
import { config } from "../config.js";
import { assertPublicHost } from "./urlGuard.js";
import { findSession } from "./sessions.js";
import {
  accessibilityScore,
  performanceScore,
  seoScore,
  type Impact,
  type PerfMetrics,
  type SeoChecks,
} from "./score.js";

// Old versions saved screenshots as files here; new audits keep them in the database
export const SCREENSHOT_DIR = path.resolve(process.cwd(), "screenshots");

const MAX_NODES_PER_RULE = 5;
const MAX_ISSUES = 100;

export interface FoundIssue {
  ruleId: string;
  impact: Impact | null;
  help: string;
  description: string;
  helpUrl: string;
  selector: string;
  html: string;
  failureSummary: string;
}

export interface AuditOutcome {
  finalUrl: string;
  pageTitle: string;
  issues: FoundIssue[];
  perf: PerfMetrics;
  seo: SeoChecks;
  scores: { accessibility: number; performance: number; seo: number };
  screenshot: Buffer;
}

// Shape of the axe-core result we read inside the browser
interface AxeNode {
  target: unknown[];
  html: string;
  failureSummary?: string;
}
interface AxeViolation {
  id: string;
  impact?: Impact | null;
  help: string;
  description: string;
  helpUrl: string;
  nodes: AxeNode[];
}

export async function runAudit(url: string): Promise<AuditOutcome> {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      bypassCSP: true, // many sites block injected scripts; we need to inject axe-core
      storageState: findSession(url), // logged-in cookies if you ran `npm run login` for this site
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 FixMyUI/0.1",
    });
    const page = await context.newPage();

    // On the small public server, skip videos/audio: big downloads that don't affect the audit
    if (config.publicMode) {
      await page.route("**/*", (route) =>
        SKIPPED_RESOURCE_TYPES.has(route.request().resourceType()) ? route.abort() : route.continue(),
      );
    }

    // Record Largest Contentful Paint as the page loads
    await page.addInitScript(() => {
      const w = window as unknown as { __lcp: number };
      w.__lcp = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) w.__lcp = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
    });

    await page.goto(url, { waitUntil: "load", timeout: config.pageTimeoutMs });
    await page.waitForTimeout(1500); // let late content render

    // A redirect could land on an internal address, so check the final URL too
    const finalUrl = page.url();
    await assertPublicHost(new URL(finalUrl));

    // 1) Accessibility: inject axe-core and run it inside the page
    await page.addScriptTag({ content: axe.source });
    const violations = await page.evaluate(async () => {
      const w = window as unknown as { axe: { run: (ctx: Document, opts: object) => Promise<{ violations: unknown[] }> } };
      const result = await w.axe.run(document, { resultTypes: ["violations"] });
      return result.violations;
    }) as AxeViolation[];

    // 2) Performance metrics from the browser's Performance API
    const perf = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const bytes = resources.reduce((sum, r) => sum + (r.transferSize || 0), nav?.transferSize ?? 0);
      const lcp = (window as unknown as { __lcp: number }).__lcp;
      return {
        ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
        domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        loadMs: nav ? Math.round(nav.loadEventEnd) : null,
        lcpMs: lcp ? Math.round(lcp) : null,
        transferKb: Math.round(bytes / 1024),
        requests: resources.length + 1,
      };
    });

    // 3) Basic SEO checks
    const seo = await page.evaluate(() => ({
      hasTitle: document.title.trim().length > 0,
      hasMetaDescription: !!document.querySelector('meta[name="description"]')?.getAttribute("content"),
      h1Count: document.querySelectorAll("h1").length,
      hasLang: !!document.documentElement.lang,
      hasCanonical: !!document.querySelector('link[rel="canonical"]'),
      hasViewport: !!document.querySelector('meta[name="viewport"]'),
    }));

    // 4) Screenshot for the report. Kept in the database (not a file) because free cloud
    //    servers wipe their disk on every restart.
    const screenshot = await page.screenshot({ type: "jpeg", quality: 60 });

    // Flatten violations into one issue per failing element (capped)
    const issues: FoundIssue[] = [];
    for (const v of violations) {
      for (const node of v.nodes.slice(0, MAX_NODES_PER_RULE)) {
        if (issues.length >= MAX_ISSUES) break;
        issues.push({
          ruleId: v.id,
          impact: v.impact ?? null,
          help: v.help,
          description: v.description,
          helpUrl: v.helpUrl,
          selector: node.target.map(String).join(" "),
          html: node.html.slice(0, 2000),
          failureSummary: node.failureSummary ?? "",
        });
      }
    }

    return {
      finalUrl,
      pageTitle: await page.title(),
      issues,
      perf,
      seo,
      scores: {
        accessibility: accessibilityScore(violations.map((v) => ({ impact: v.impact ?? null, nodeCount: v.nodes.length }))),
        performance: performanceScore(perf),
        seo: seoScore(seo),
      },
      screenshot,
    };
  } finally {
    await browser.close();
  }
}
