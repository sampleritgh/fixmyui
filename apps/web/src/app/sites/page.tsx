"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { siteApi, type SiteSummary } from "@/lib/api";

export default function SitesPage() {
  const [sites, setSites] = useState<SiteSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    siteApi.list().then(setSites).catch((err) => setError(err.message));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Website audits</h1>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!sites && !error && <p>Loading…</p>}
      {sites && sites.length === 0 && (
        <p>
          No website audits yet. On the <Link href="/" className="text-brand-600 underline">home page</Link>, choose
          &quot;Whole website&quot;.
        </p>
      )}
      {sites && sites.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">Website</th>
                <th scope="col" className="px-4 py-3">Pages</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3">A11y</th>
                <th scope="col" className="px-4 py-3">Perf</th>
                <th scope="col" className="px-4 py-3">SEO</th>
                <th scope="col" className="px-4 py-3">When</th>
              </tr>
            </thead>
            <tbody>
              {sites.map((s) => (
                <tr key={s.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <Link href={`/sites/${s.id}`} className="font-medium text-brand-700 underline">
                      {new URL(s.start_url).host}
                    </Link>
                    {s.logged_in && <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">logged in</span>}
                  </td>
                  <td className="px-4 py-3">{s.pages_found}</td>
                  <td className="px-4 py-3 capitalize">{s.status}</td>
                  <td className="px-4 py-3">{s.accessibility_score ?? "–"}</td>
                  <td className="px-4 py-3">{s.performance_score ?? "–"}</td>
                  <td className="px-4 py-3">{s.seo_score ?? "–"}</td>
                  <td className="px-4 py-3 text-slate-500">{new Date(s.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
