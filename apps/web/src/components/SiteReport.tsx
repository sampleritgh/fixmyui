"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { siteApi, type SiteAudit, type SitePage } from "@/lib/api";
import { ScoreCard } from "./ScoreCard";

const IMPACT_STYLE: Record<string, string> = {
  critical: "bg-red-100 text-red-800",
  serious: "bg-orange-100 text-orange-800",
  moderate: "bg-amber-100 text-amber-800",
  minor: "bg-slate-100 text-slate-700",
};

const ms = (v: number | null) => (v == null ? "–" : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`);

function scoreClass(v: number | null) {
  if (v == null) return "text-slate-400";
  if (v >= 90) return "text-green-700";
  if (v >= 50) return "text-amber-700";
  return "text-red-700 font-semibold";
}

function pathOf(p: SitePage) {
  try {
    const u = new URL(p.final_url ?? p.url);
    return u.pathname + u.search;
  } catch {
    return p.url;
  }
}

type SortKey = "accessibility_score" | "performance_score" | "seo_score" | "issue_count";

export function SiteReport({ id }: { id: string }) {
  const [site, setSite] = useState<SiteAudit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("accessibility_score");

  // Poll every 3 seconds while pages are being discovered or audited
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    async function load() {
      try {
        const data = await siteApi.get(id);
        if (cancelled) return;
        setSite(data);
        if (data.status === "discovering" || data.status === "auditing") timer = setTimeout(load, 3000);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the site audit");
      }
    }
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id]);

  if (error) return <p role="alert" className="text-red-700">{error}</p>;
  if (!site) return <p>Loading…</p>;

  const host = new URL(site.start_url).host;

  if (site.status === "failed") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6">
        <p className="font-semibold text-red-800">The website audit failed</p>
        <p className="mt-1 text-sm text-red-800">{site.error}</p>
        <Link href="/" className="mt-3 inline-block text-sm text-brand-700 underline">Try again</Link>
      </div>
    );
  }

  if (site.status === "discovering") {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center" aria-live="polite">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
        <p className="mt-4 font-semibold">Finding pages on {host}…</p>
        <p className="mt-1 text-sm text-slate-600">Following links, up to {site.max_pages} pages</p>
      </div>
    );
  }

  const { done, total } = site.progress;
  const running = site.status === "auditing";
  const pct = total ? Math.round((done / total) * 100) : 0;
  // Worst first: low score = top of the list, but most issues = top for the issue column
  const sorted = [...site.pages].sort((a, b) =>
    sort === "issue_count" ? b.issue_count - a.issue_count : (a[sort] ?? 101) - (b[sort] ?? 101),
  );

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-sm text-slate-500">Whole-website audit</p>
        <h1 className="text-2xl font-bold break-all">{host}</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-slate-100 px-2 py-1">{total} pages</span>
          <span className={`rounded-full px-2 py-1 ${site.logged_in ? "bg-green-100 text-green-800" : "bg-slate-100"}`}>
            {site.logged_in ? "Logged in (saved session)" : "Not logged in"}
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-1">{new Date(site.created_at).toLocaleString()}</span>
        </div>
        {site.note && (
          <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {site.note}
          </p>
        )}
      </header>

      {running && (
        <div aria-live="polite" className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex justify-between text-sm">
            <span className="font-medium">Auditing pages in a real browser…</span>
            <span>{done} / {total}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Audit progress">
            <div className="h-2 rounded-full bg-brand-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-slate-500">Scores below update as each page finishes.</p>
        </div>
      )}

      <section aria-labelledby="avg-h" className="space-y-3">
        <h2 id="avg-h" className="text-lg font-semibold">Average scores across all pages</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <ScoreCard label="Accessibility" score={site.averages.accessibility} />
          <ScoreCard label="Performance" score={site.averages.performance} />
          <ScoreCard label="SEO" score={site.averages.seo} />
        </div>
        <dl className="grid grid-cols-3 gap-4 rounded-xl border border-slate-200 bg-white p-4 text-center text-sm">
          <div><dt className="text-slate-500">Avg. LCP</dt><dd className="text-lg font-semibold">{ms(site.averages.lcpMs)}</dd></div>
          <div><dt className="text-slate-500">Avg. load time</dt><dd className="text-lg font-semibold">{ms(site.averages.loadMs)}</dd></div>
          <div><dt className="text-slate-500">Avg. page weight</dt><dd className="text-lg font-semibold">{site.averages.transferKb ?? "–"} KB</dd></div>
        </dl>
      </section>

      <section aria-labelledby="common-h" className="space-y-3">
        <div>
          <h2 id="common-h" className="text-lg font-semibold">Fix these first: issues repeated across pages</h2>
          <p className="text-sm text-slate-600">
            A problem on many pages usually lives in one shared component (header, footer, layout). Fix it once, and
            every page improves.
          </p>
        </div>
        {site.commonIssues.length === 0 ? (
          <p className="text-sm text-slate-600">{running ? "Collecting issues…" : "No accessibility issues found. 🎉"}</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {site.commonIssues.map((c) => (
              <li key={c.rule_id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${IMPACT_STYLE[c.impact ?? "minor"]}`}>
                      {c.impact ?? "minor"}
                    </span>
                    <code className="text-xs text-slate-500">{c.rule_id}</code>
                  </div>
                  <p className="mt-1 font-medium">{c.help}</p>
                  <p className="text-sm text-slate-600">
                    On <strong>{c.page_count} of {total}</strong> pages · {c.element_count} elements
                  </p>
                </div>
                <div className="flex gap-3 text-sm">
                  <Link href={`/audits/${c.sample_audit_id}`} className="rounded-lg border border-brand-600 px-3 py-1.5 font-medium text-brand-700 hover:bg-brand-50">
                    See example &amp; AI fix
                  </Link>
                  <a href={c.help_url} target="_blank" rel="noreferrer" className="self-center text-slate-500 underline">
                    Rule docs
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="pages-h" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="pages-h" className="text-lg font-semibold">Every page</h2>
          <label className="text-sm">
            Worst first by{" "}
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="rounded border border-slate-300 px-2 py-1">
              <option value="accessibility_score">Accessibility</option>
              <option value="performance_score">Performance</option>
              <option value="seo_score">SEO</option>
              <option value="issue_count">Most issues</option>
            </select>
          </label>
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">Page</th>
                <th scope="col" className="px-4 py-3">A11y</th>
                <th scope="col" className="px-4 py-3">Perf</th>
                <th scope="col" className="px-4 py-3">SEO</th>
                <th scope="col" className="px-4 py-3">LCP</th>
                <th scope="col" className="px-4 py-3">Issues</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="max-w-xs px-4 py-3">
                    <Link href={`/audits/${p.id}`} className="font-medium text-brand-700 underline break-all">
                      {pathOf(p)}
                    </Link>
                    {p.page_title && <p className="truncate text-xs text-slate-500">{p.page_title}</p>}
                    {p.status === "failed" && <p className="text-xs text-red-700">Failed: {p.error}</p>}
                    {(p.status === "queued" || p.status === "running") && (
                      <p className="text-xs text-slate-500 capitalize">{p.status}…</p>
                    )}
                  </td>
                  <td className={`px-4 py-3 ${scoreClass(p.accessibility_score)}`}>{p.accessibility_score ?? "–"}</td>
                  <td className={`px-4 py-3 ${scoreClass(p.performance_score)}`}>{p.performance_score ?? "–"}</td>
                  <td className={`px-4 py-3 ${scoreClass(p.seo_score)}`}>{p.seo_score ?? "–"}</td>
                  <td className="px-4 py-3">{ms(p.perf?.lcpMs ?? null)}</td>
                  <td className="px-4 py-3">{p.status === "done" ? p.issue_count : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
