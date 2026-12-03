"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, type AuditSummary } from "@/lib/api";

export default function HistoryPage() {
  const [audits, setAudits] = useState<AuditSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listAudits().then(setAudits).catch((err) => setError(err.message));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Audit history</h1>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!audits && !error && <p>Loading…</p>}
      {audits && audits.length === 0 && (
        <p>
          No audits yet. <Link href="/" className="text-brand-600 underline">Run your first one</Link>.
        </p>
      )}
      {audits && audits.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">Website</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3">A11y</th>
                <th scope="col" className="px-4 py-3">Perf</th>
                <th scope="col" className="px-4 py-3">SEO</th>
                <th scope="col" className="px-4 py-3">Issues</th>
                <th scope="col" className="px-4 py-3">When</th>
              </tr>
            </thead>
            <tbody>
              {audits.map((a) => (
                <tr key={a.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <Link href={`/audits/${a.id}`} className="font-medium text-brand-700 underline">
                      {a.page_title || a.url}
                    </Link>
                  </td>
                  <td className="px-4 py-3 capitalize">{a.status}</td>
                  <td className="px-4 py-3">{a.accessibility_score ?? "–"}</td>
                  <td className="px-4 py-3">{a.performance_score ?? "–"}</td>
                  <td className="px-4 py-3">{a.seo_score ?? "–"}</td>
                  <td className="px-4 py-3">{a.issue_count}</td>
                  <td className="px-4 py-3 text-slate-500">{new Date(a.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
