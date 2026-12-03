"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, API_URL, type Audit } from "@/lib/api";
import { ScoreCard } from "./ScoreCard";
import { IssueCard } from "./IssueCard";

const ms = (v: number | null) => (v == null ? "–" : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`);

export function AuditReport({ id }: { id: string }) {
  const [audit, setAudit] = useState<Audit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");

  // Poll every 2 seconds until the audit finishes
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    async function load() {
      try {
        const data = await api.getAudit(id);
        if (cancelled) return;
        setAudit(data);
        if (data.status === "queued" || data.status === "running") timer = setTimeout(load, 2000);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the audit");
      }
    }
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id]);

  if (error) return <p role="alert" className="text-red-700">{error}</p>;
  if (!audit) return <p>Loading…</p>;

  if (audit.status === "queued" || audit.status === "running") {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center" aria-live="polite">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
        <p className="mt-4 font-semibold">{audit.status === "queued" ? "Waiting in queue…" : "Auditing in a real browser…"}</p>
        <p className="mt-1 text-sm text-slate-600">{audit.url} · usually takes 10–40 seconds</p>
      </div>
    );
  }

  if (audit.status === "failed") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6">
        <p className="font-semibold text-red-800">The audit failed</p>
        <p className="mt-1 text-sm text-red-800">{audit.error}</p>
        <Link href="/" className="mt-3 inline-block text-sm text-brand-700 underline">
          Try another URL
        </Link>
      </div>
    );
  }

  const counts = audit.issues.reduce<Record<string, number>>((acc, i) => {
    const k = i.impact ?? "minor";
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});
  const shown = filter === "all" ? audit.issues : audit.issues.filter((i) => (i.impact ?? "minor") === filter);
  const seoRows: [string, boolean][] = audit.seo
    ? [
        ["Page title", audit.seo.hasTitle],
        ["Meta description", audit.seo.hasMetaDescription],
        [`Exactly one <h1> (found ${audit.seo.h1Count})`, audit.seo.h1Count === 1],
        ["<html lang> set", audit.seo.hasLang],
        ["Canonical link", audit.seo.hasCanonical],
        ["Mobile viewport tag", audit.seo.hasViewport],
      ]
    : [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">{audit.page_title || audit.url}</h1>
        <a href={audit.final_url ?? audit.url} target="_blank" rel="noreferrer" className="text-sm text-brand-600 underline">
          {audit.final_url ?? audit.url}
        </a>
        <p className="text-xs text-slate-500">Audited {new Date(audit.created_at).toLocaleString()}</p>
      </div>

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Scores">
        <ScoreCard label="Accessibility" score={audit.accessibility_score} previous={audit.previous?.accessibility_score} />
        <ScoreCard label="Performance" score={audit.performance_score} previous={audit.previous?.performance_score} />
        <ScoreCard label="SEO" score={audit.seo_score} previous={audit.previous?.seo_score} />
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Performance metrics</h2>
          {audit.perf && (
            <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-slate-600">Largest Contentful Paint</dt>
              <dd className="font-medium">{ms(audit.perf.lcpMs)}</dd>
              <dt className="text-slate-600">Server response (TTFB)</dt>
              <dd className="font-medium">{ms(audit.perf.ttfbMs)}</dd>
              <dt className="text-slate-600">Page load</dt>
              <dd className="font-medium">{ms(audit.perf.loadMs)}</dd>
              <dt className="text-slate-600">Page weight</dt>
              <dd className="font-medium">{audit.perf.transferKb} KB</dd>
              <dt className="text-slate-600">Requests</dt>
              <dd className="font-medium">{audit.perf.requests}</dd>
            </dl>
          )}
          <h2 className="mt-5 font-semibold">SEO checks</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {seoRows.map(([label, ok]) => (
              <li key={label} className="flex gap-2">
                <span aria-hidden>{ok ? "✅" : "❌"}</span>
                <span>{label}</span>
                <span className="sr-only">{ok ? "passed" : "failed"}</span>
              </li>
            ))}
          </ul>
        </div>
        {audit.has_screenshot && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`${API_URL}/api/audits/${audit.id}/screenshot`}
            alt={`Screenshot of ${audit.page_title || audit.url}`}
            className="w-full rounded-xl border border-slate-200"
          />
        )}
      </section>

      <section aria-labelledby="issues-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="issues-heading" className="text-xl font-bold">
            Accessibility issues ({audit.issues.length})
          </h2>
          <div className="flex flex-wrap gap-2 text-sm" role="group" aria-label="Filter by impact">
            {["all", "critical", "serious", "moderate", "minor"].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={`rounded-full border px-3 py-1 capitalize ${
                  filter === f ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white"
                }`}
              >
                {f} {f !== "all" && counts[f] ? `(${counts[f]})` : ""}
              </button>
            ))}
          </div>
        </div>

        {audit.issues.length === 0 ? (
          <p className="mt-4 rounded-xl border border-green-200 bg-green-50 p-5 text-green-900">
            🎉 No automatically detectable accessibility issues on this page.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {shown.map((issue) => (
              <IssueCard key={issue.id} issue={issue} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
