import type { Page } from "playwright";
import { config } from "../config.js";
import { launchBrowser } from "./browser.js";
import { assertPublicHost } from "./urlGuard.js";
import { canonicalPageUrl, filterLinks } from "./links.js";
import { findSession } from "./sessions.js";

export interface CrawlResult {
  pages: string[];
  loggedIn: boolean;
  note: string | null;
}

/** Opens a page, retrying once: Wi-Fi blips and slow DNS shouldn't drop a page from the report. */
async function openPage(page: Page, url: string) {
  try {
    return await page.goto(url, { waitUntil: "domcontentloaded", timeout: config.pageTimeoutMs });
  } catch {
    await page.waitForTimeout(1500);
    return await page.goto(url, { waitUntil: "domcontentloaded", timeout: config.pageTimeoutMs });
  }
}

const LOGIN_PATH = /(log-?in|sign-?in|auth)/i;

/**
 * Finds pages of one website by following its links (breadth-first:
 * home page first, then the pages it links to, then their links...).
 *
 * - Stays on the same website (same origin).
 * - Never follows logout/delete links or file downloads (see links.ts).
 * - Uses a saved login session for this website if one exists.
 * - `extraUrls` lets you add pages that are only reachable by buttons
 *   (common in React apps where navigation is not an <a href>).
 */
export async function crawlSite(startUrl: string, maxPages: number, extraUrls: string[] = []): Promise<CrawlResult> {
  const start = new URL(startUrl);
  await assertPublicHost(start);
  const origin = start.origin;
  const session = findSession(startUrl);

  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      storageState: session, // undefined = not logged in
    });
    const page = await context.newPage();

    const queue = [canonicalPageUrl(start), ...extraUrls];
    const queued = new Set(queue);
    const pages: string[] = [];
    let note: string | null = null;
    let visits = 0;

    // Visit at most a few more pages than we keep, so broken links don't stop the crawl
    while (queue.length > 0 && pages.length < maxPages && visits < maxPages * 3) {
      const url = queue.shift()!;
      visits++;
      try {
        const response = await openPage(page, url);
        await page.waitForTimeout(1200); // React/Angular apps render links after load
        const finalUrl = new URL(page.url());
        if (finalUrl.origin !== origin) continue; // redirected to another site
        if (response && response.status() >= 400) continue; // 404 etc.

        // If we were sent to a login page, the session is missing or expired
        if (pages.length === 0 && LOGIN_PATH.test(finalUrl.pathname) && !LOGIN_PATH.test(start.pathname)) {
          note = session
            ? "The saved login session looks expired (we were sent to the login page). Run `npm run login` again."
            : "This site redirected to a login page. Run `npm run login -- <url>` to audit the logged-in pages.";
        }

        const key = canonicalPageUrl(finalUrl);
        if (!pages.includes(key)) pages.push(key);

        const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href") ?? ""));
        for (const link of filterLinks(hrefs, page.url(), origin)) {
          if (!queued.has(link)) {
            queued.add(link);
            queue.push(link);
          }
        }
      } catch {
        // Page timed out or failed: skip it and keep crawling
      }
    }

    if (pages.length === 0) throw new Error("Could not open any page of this website.");
    return { pages, loggedIn: !!session, note };
  } finally {
    await browser.close();
  }
}
