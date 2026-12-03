import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { query } from "./db.js";
import { enqueueAudit } from "./audit/queue.js";
import { enqueueSiteAudit } from "./audit/siteQueue.js";
import { findSession } from "./audit/sessions.js";
import { assertPublicHost, normalizeUrl } from "./audit/urlGuard.js";
import { generateFix } from "./ai/generateFix.js";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import { RateLimiter, waitMessage } from "./rateLimit.js";
import { SCREENSHOT_DIR } from "./audit/runAudit.js";

export const router = Router();

// Wrap async handlers so thrown errors reach the error middleware
const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

// Per-visitor limits (see config.ts). A whole-site audit counts as one audit per page it may crawl.
const auditLimiter = new RateLimiter(config.auditsPerHour, 60 * 60 * 1000);
const fixLimiter = new RateLimiter(config.aiFixesPerDay, 24 * 60 * 60 * 1000);
const visitor = (req: Request) => req.ip ?? "unknown";

function tooMany(res: Response, seconds: number, what: string) {
  res.setHeader("Retry-After", String(seconds));
  return res.status(429).json({ error: `Free demo limit reached for ${what}. Please try again in ${waitMessage(seconds)}.` });
}

/** GET /api/config -> limits the frontend should show */
router.get("/config", (_req, res) => {
  res.json({ publicMode: config.publicMode, maxSitePages: config.maxSitePages });
});

const createAuditBody = z.object({ url: z.string().min(4).max(2000) });
const uuid = z.string().uuid();

/** POST /api/audits  { url } -> starts an audit, returns its id */
router.post(
  "/audits",
  wrap(async (req, res) => {
    const parsed = createAuditBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Please send a JSON body like { \"url\": \"example.com\" }" });

    let url: URL;
    try {
      url = normalizeUrl(parsed.data.url);
      await assertPublicHost(url);
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Invalid URL" });
    }

    const wait = auditLimiter.take(visitor(req));
    if (wait) return tooMany(res, wait, "audits");

    const [audit] = await query<{ id: string }>(`INSERT INTO audits (url) VALUES ($1) RETURNING id`, [url.toString()]);
    enqueueAudit(audit.id, url.toString());
    res.status(202).json({ id: audit.id, status: "queued" });
  }),
);

/** GET /api/audits -> latest audits for the history page */
router.get(
  "/audits",
  wrap(async (_req, res) => {
    const rows = await query(
      `SELECT a.id, a.url, a.page_title, a.status, a.accessibility_score, a.performance_score, a.seo_score,
              a.created_at, (SELECT count(*)::int FROM issues i WHERE i.audit_id = a.id) AS issue_count
         FROM audits a
        WHERE a.site_audit_id IS NULL -- pages of a whole-site audit are shown in that site report instead
        ORDER BY a.created_at DESC
        LIMIT 50`,
    );
    res.json(rows);
  }),
);

/** GET /api/audits/:id -> full report, its issues, and the previous audit of the same URL (for before/after) */
router.get(
  "/audits/:id",
  wrap(async (req, res) => {
    const id = uuid.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: "Invalid audit id" });

    // List columns explicitly so the screenshot bytes are not sent on every poll
    const [audit] = await query(
      `SELECT id, url, final_url, page_title, status, error, accessibility_score, performance_score, seo_score,
              perf, seo, created_at, finished_at, site_audit_id,
              (screenshot IS NOT NULL OR screenshot_file IS NOT NULL) AS has_screenshot
         FROM audits WHERE id = $1`,
      [id.data],
    );
    if (!audit) return res.status(404).json({ error: "Audit not found" });

    const issues = await query(
      `SELECT * FROM issues WHERE audit_id = $1
        ORDER BY CASE impact WHEN 'critical' THEN 1 WHEN 'serious' THEN 2 WHEN 'moderate' THEN 3 ELSE 4 END, id`,
      [id.data],
    );
    const [previous] = await query(
      `SELECT id, accessibility_score, performance_score, seo_score, created_at
         FROM audits
        WHERE url = $1 AND status = 'done' AND created_at < $2
        ORDER BY created_at DESC LIMIT 1`,
      [audit.url, audit.created_at],
    );
    res.json({ ...audit, issues, previous: previous ?? null });
  }),
);

/** GET /api/audits/:id/screenshot -> the JPEG screenshot (from the database, or an old file) */
router.get(
  "/audits/:id/screenshot",
  wrap(async (req, res) => {
    const id = uuid.safeParse(req.params.id);
    if (!id.success) return res.status(400).end();
    const [row] = await query<{ screenshot: Buffer | null; screenshot_file: string | null }>(
      `SELECT screenshot, screenshot_file FROM audits WHERE id = $1`,
      [id.data],
    );
    res.setHeader("Cache-Control", "public, max-age=86400");
    if (row?.screenshot) return res.type("image/jpeg").send(row.screenshot);
    const file = row?.screenshot_file ? path.join(SCREENSHOT_DIR, path.basename(row.screenshot_file)) : null;
    if (file && fs.existsSync(file)) return res.sendFile(file);
    res.status(404).end();
  }),
);

/** POST /api/issues/:id/fix -> asks Claude for an explanation + fixed code (cached in the database) */
router.post(
  "/issues/:id/fix",
  wrap(async (req, res) => {
    const issueId = Number(req.params.id);
    if (!Number.isInteger(issueId)) return res.status(400).json({ error: "Invalid issue id" });

    const [issue] = await query(
      `SELECT i.*, a.final_url, a.url FROM issues i JOIN audits a ON a.id = i.audit_id WHERE i.id = $1`,
      [issueId],
    );
    if (!issue) return res.status(404).json({ error: "Issue not found" });
    if (issue.ai_fixed_code) return res.json({ explanation: issue.ai_explanation, fixedCode: issue.ai_fixed_code, cached: true });

    // Only new AI calls count towards the limit (cached fixes are free)
    const wait = fixLimiter.take(visitor(req));
    if (wait) return tooMany(res, wait, "AI fixes");

    const fix = await generateFix({
      ruleId: issue.rule_id,
      impact: issue.impact,
      help: issue.help,
      description: issue.description,
      html: issue.html,
      failureSummary: issue.failure_summary,
      pageUrl: issue.final_url ?? issue.url,
    });
    await query(`UPDATE issues SET ai_explanation = $2, ai_fixed_code = $3 WHERE id = $1`, [
      issueId,
      fix.explanation,
      fix.fixedCode,
    ]);
    res.json({ ...fix, cached: false });
  }),
);

// ---------------------------------------------------------------------------
// Whole-site audits
// ---------------------------------------------------------------------------

const createSiteBody = z.object({
  url: z.string().min(4).max(2000),
  maxPages: z.number().int().min(1).max(30).default(5),
  extraUrls: z.array(z.string().max(2000)).max(50).default([]),
});

/** POST /api/sites { url, maxPages?, extraUrls? } -> crawls the site and audits every page found */
router.post(
  "/sites",
  wrap(async (req, res) => {
    const parsed = createSiteBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Send { url, maxPages (1-30), extraUrls: [] }" });

    let start: URL;
    try {
      start = normalizeUrl(parsed.data.url);
      await assertPublicHost(start);
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : "Invalid URL" });
    }

    const maxPages = Math.min(parsed.data.maxPages, config.maxSitePages);
    const wait = auditLimiter.take(visitor(req));
    if (wait) return tooMany(res, wait, "audits");

    // Extra pages may be full URLs or paths like /dashboard; they must be on the same website
    const extras: string[] = [];
    for (const raw of parsed.data.extraUrls.map((u) => u.trim()).filter(Boolean)) {
      let u: URL;
      try {
        u = new URL(raw, start);
      } catch {
        return res.status(400).json({ error: `Not a valid page: ${raw}` });
      }
      if (u.origin !== start.origin) return res.status(400).json({ error: `${raw} is not on ${start.host}` });
      extras.push(u.toString());
    }

    const [site] = await query<{ id: string }>(
      `INSERT INTO site_audits (start_url, max_pages, extra_urls, logged_in) VALUES ($1, $2, $3, $4) RETURNING id`,
      [start.toString(), maxPages, extras, !!findSession(start.toString())],
    );
    enqueueSiteAudit(site.id, start.toString(), maxPages, extras.slice(0, maxPages));
    res.status(202).json({ id: site.id, status: "discovering" });
  }),
);

/** GET /api/sites -> latest whole-site audits with average scores */
router.get(
  "/sites",
  wrap(async (_req, res) => {
    const rows = await query(
      `SELECT s.id, s.start_url, s.status, s.logged_in, s.pages_found, s.created_at,
              round(avg(a.accessibility_score))::int AS accessibility_score,
              round(avg(a.performance_score))::int   AS performance_score,
              round(avg(a.seo_score))::int           AS seo_score
         FROM site_audits s
         LEFT JOIN audits a ON a.site_audit_id = s.id AND a.status = 'done'
        GROUP BY s.id
        ORDER BY s.created_at DESC
        LIMIT 50`,
    );
    res.json(rows);
  }),
);

/** GET /api/sites/:id -> progress, average scores, issues repeated across pages, and every page */
router.get(
  "/sites/:id",
  wrap(async (req, res) => {
    const id = uuid.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: "Invalid site audit id" });

    // Safety net: close the site audit if all pages finished (e.g. after a restart)
    await query(
      `UPDATE site_audits s SET status = 'done', finished_at = now()
        WHERE s.id = $1 AND s.status = 'auditing'
          AND NOT EXISTS (SELECT 1 FROM audits a WHERE a.site_audit_id = s.id AND a.status IN ('queued', 'running'))`,
      [id.data],
    );

    const [site] = await query(`SELECT * FROM site_audits WHERE id = $1`, [id.data]);
    if (!site) return res.status(404).json({ error: "Site audit not found" });

    const pages = await query(
      `SELECT a.id, a.url, a.final_url, a.page_title, a.status, a.error,
              a.accessibility_score, a.performance_score, a.seo_score, a.perf,
              (SELECT count(*)::int FROM issues i WHERE i.audit_id = a.id) AS issue_count
         FROM audits a
        WHERE a.site_audit_id = $1
        ORDER BY a.created_at`,
      [id.data],
    );

    const [averages] = await query(
      `SELECT round(avg(accessibility_score))::int AS accessibility,
              round(avg(performance_score))::int   AS performance,
              round(avg(seo_score))::int           AS seo,
              round(avg((perf->>'lcpMs')::numeric))::int    AS "lcpMs",
              round(avg((perf->>'loadMs')::numeric))::int   AS "loadMs",
              round(avg((perf->>'transferKb')::numeric))::int AS "transferKb"
         FROM audits WHERE site_audit_id = $1 AND status = 'done'`,
      [id.data],
    );

    // The same problem on many pages usually comes from ONE shared component (header, footer, layout).
    // Fixing it once fixes every page, so these are the highest-value fixes.
    const commonIssues = await query(
      `SELECT i.rule_id,
              (array_agg(i.impact ORDER BY CASE i.impact WHEN 'critical' THEN 1 WHEN 'serious' THEN 2
                                                         WHEN 'moderate' THEN 3 ELSE 4 END))[1] AS impact, max(i.help) AS help, max(i.help_url) AS help_url,
              count(DISTINCT i.audit_id)::int AS page_count,
              count(*)::int AS element_count,
              min(i.id) AS sample_issue_id,
              (array_agg(i.audit_id ORDER BY i.id))[1] AS sample_audit_id
         FROM issues i
         JOIN audits a ON a.id = i.audit_id
        WHERE a.site_audit_id = $1
        GROUP BY i.rule_id
        ORDER BY count(DISTINCT i.audit_id) DESC,
                 min(CASE i.impact WHEN 'critical' THEN 1 WHEN 'serious' THEN 2 WHEN 'moderate' THEN 3 ELSE 4 END),
                 count(*) DESC
        LIMIT 25`,
      [id.data],
    );

    const done = pages.filter((p) => p.status === "done" || p.status === "failed").length;
    res.json({ ...site, pages, averages, commonIssues, progress: { done, total: pages.length } });
  }),
);
