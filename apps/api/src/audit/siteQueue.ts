import { query } from "../db.js";
import { crawlSite } from "./crawlSite.js";
import { enqueueAudit } from "./queue.js";

/**
 * Whole-site audit flow:
 *   1. status 'discovering' -> crawl the site to find its pages
 *   2. create one normal page audit per page (linked by site_audit_id)
 *   3. status 'auditing'    -> the existing audit queue runs them
 *   4. status 'done'        -> set by finishSiteIfComplete() in queue.ts when the last page audit finishes
 * Crawls run one at a time so a laptop isn't overloaded.
 */
const waiting: { siteId: string; url: string; maxPages: number; extraUrls: string[] }[] = [];
let crawling = false;

export function enqueueSiteAudit(siteId: string, url: string, maxPages: number, extraUrls: string[]) {
  waiting.push({ siteId, url, maxPages, extraUrls });
  void pump();
}

async function pump() {
  if (crawling) return;
  const job = waiting.shift();
  if (!job) return;
  crawling = true;
  try {
    await runSiteJob(job.siteId, job.url, job.maxPages, job.extraUrls);
  } catch (err) {
    console.error(`Site audit ${job.siteId} crashed:`, err);
  } finally {
    crawling = false;
    void pump();
  }
}

async function runSiteJob(siteId: string, url: string, maxPages: number, extraUrls: string[]) {
  try {
    const crawl = await crawlSite(url, maxPages, extraUrls);
    const ids: { id: string; url: string }[] = [];
    for (const pageUrl of crawl.pages) {
      const [row] = await query<{ id: string }>(
        `INSERT INTO audits (url, site_audit_id) VALUES ($1, $2) RETURNING id`,
        [pageUrl, siteId],
      );
      ids.push({ id: row.id, url: pageUrl });
    }
    await query(
      `UPDATE site_audits SET status = 'auditing', pages_found = $2, logged_in = $3, note = $4 WHERE id = $1`,
      [siteId, crawl.pages.length, crawl.loggedIn, crawl.note],
    );
    ids.forEach((a) => enqueueAudit(a.id, a.url));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await query(`UPDATE site_audits SET status = 'failed', error = $2, finished_at = now() WHERE id = $1`, [
      siteId,
      message.slice(0, 500),
    ]);
  }
}

/** After a server restart, restart crawls that never finished (page audits resume via the audit queue). */
export async function resumeUnfinishedSites() {
  const rows = await query<{ id: string; start_url: string; max_pages: number; extra_urls: string[] }>(
    `SELECT id, start_url, max_pages, extra_urls FROM site_audits WHERE status = 'discovering' ORDER BY created_at`,
  );
  rows.forEach((r) => enqueueSiteAudit(r.id, r.start_url, r.max_pages, r.extra_urls));
  if (rows.length) console.log(`Resumed ${rows.length} unfinished site crawl(s)`);
}
