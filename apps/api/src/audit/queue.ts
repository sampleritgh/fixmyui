import { query, pool } from "../db.js";
import { config } from "../config.js";
import { runAudit } from "./runAudit.js";

/**
 * A small in-memory job queue. Audits take 10–40 seconds, so the API
 * answers immediately ("queued") and the browser runs in the background.
 * Later you can swap this for BullMQ + Redis without changing the routes.
 */
const waiting: { auditId: string; url: string }[] = [];
let running = 0;

export function enqueueAudit(auditId: string, url: string) {
  waiting.push({ auditId, url });
  pump();
}

function pump() {
  while (running < config.auditConcurrency && waiting.length > 0) {
    const job = waiting.shift()!;
    running++;
    runJob(job.auditId, job.url)
      .catch((err) => console.error(`Audit ${job.auditId} crashed:`, err))
      .then(() => finishSiteIfComplete(job.auditId))
      .catch((err) => console.error(`Could not update site status for ${job.auditId}:`, err))
      .finally(() => {
        running--;
        pump();
      });
  }
}

async function runJob(auditId: string, url: string) {
  await query(`UPDATE audits SET status = 'running' WHERE id = $1`, [auditId]);
  try {
    const result = await runAudit(url);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE audits
            SET status = 'done', final_url = $2, page_title = $3,
                accessibility_score = $4, performance_score = $5, seo_score = $6,
                perf = $7, seo = $8, screenshot = $9, finished_at = now()
          WHERE id = $1`,
        [
          auditId,
          result.finalUrl,
          result.pageTitle,
          result.scores.accessibility,
          result.scores.performance,
          result.scores.seo,
          JSON.stringify(result.perf),
          JSON.stringify(result.seo),
          result.screenshot,
        ],
      );
      for (const i of result.issues) {
        await client.query(
          `INSERT INTO issues (audit_id, rule_id, impact, help, description, help_url, selector, html, failure_summary)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [auditId, i.ruleId, i.impact, i.help, i.description, i.helpUrl, i.selector, i.html, i.failureSummary],
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await query(`UPDATE audits SET status = 'failed', error = $2, finished_at = now() WHERE id = $1`, [
      auditId,
      message.slice(0, 500),
    ]);
  }
}

/**
 * If this page audit belongs to a whole-site audit and it was the last one
 * still queued/running, mark the site audit as done.
 */
export async function finishSiteIfComplete(auditId: string) {
  await query(
    `UPDATE site_audits s SET status = 'done', finished_at = now()
      WHERE s.id = (SELECT site_audit_id FROM audits WHERE id = $1)
        AND s.status = 'auditing'
        AND NOT EXISTS (SELECT 1 FROM audits a WHERE a.site_audit_id = s.id AND a.status IN ('queued', 'running'))`,
    [auditId],
  );
}

/** If the server restarted mid-audit, put unfinished audits back in the queue. */
export async function resumeUnfinishedAudits() {
  const rows = await query<{ id: string; url: string }>(
    `SELECT id, url FROM audits WHERE status IN ('queued', 'running') ORDER BY created_at`,
  );
  rows.forEach((r) => enqueueAudit(r.id, r.url));
  if (rows.length) console.log(`Resumed ${rows.length} unfinished audit(s)`);
}
