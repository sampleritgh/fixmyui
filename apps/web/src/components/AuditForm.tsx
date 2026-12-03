"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, siteApi, type ServerConfig } from "@/lib/api";

type Mode = "page" | "site";

export function AuditForm({ initialUrl = "" }: { initialUrl?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("page");
  const [url, setUrl] = useState(initialUrl);
  const [maxPages, setMaxPages] = useState(10);
  const [extra, setExtra] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [server, setServer] = useState<ServerConfig>({ publicMode: false, maxSitePages: 30 });

  // Ask the API which limits apply (the public demo allows fewer pages and no logins)
  useEffect(() => {
    api.config().then(setServer).catch(() => {});
  }, []);
  const pageOptions = [5, 10, 20, 30].filter((n) => n <= server.maxSitePages);
  useEffect(() => {
    if (maxPages > server.maxSitePages) setMaxPages(server.maxSitePages);
  }, [server.maxSitePages, maxPages]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "page") {
        const { id } = await api.createAudit(url);
        router.push(`/audits/${id}`);
      } else {
        const extraUrls = extra.split("\n").map((s) => s.trim()).filter(Boolean);
        const { id } = await siteApi.create(url, maxPages, extraUrls);
        router.push(`/sites/${id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the audit");
      setLoading(false);
    }
  }

  const tab = (value: Mode, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={mode === value}
      onClick={() => setMode(value)}
      className={`rounded-md px-4 py-2 text-sm font-medium ${
        mode === value ? "bg-white text-brand-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
      }`}
    >
      {label}
    </button>
  );

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <div role="radiogroup" aria-label="What to audit" className="inline-flex rounded-lg bg-slate-100 p-1">
        {tab("page", "Single page")}
        {tab("site", "Whole website")}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="url" className="sr-only">
          Website URL
        </label>
        <input
          id="url"
          type="text"
          inputMode="url"
          required
          placeholder={mode === "page" ? "example.com/pricing" : "example.com"}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? "url-error" : undefined}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        />
        {mode === "site" && (
          <>
            <label htmlFor="max-pages" className="sr-only">
              Maximum pages
            </label>
            <select
              id="max-pages"
              value={maxPages}
              onChange={(e) => setMaxPages(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-3"
            >
              {(pageOptions.length ? pageOptions : [server.maxSitePages]).map((n) => (
                <option key={n} value={n}>
                  Up to {n} pages
                </option>
              ))}
            </select>
          </>
        )}
        <button
          type="submit"
          disabled={loading || url.trim().length < 4}
          className="rounded-lg bg-brand-600 px-6 py-3 font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Starting…" : mode === "page" ? "Audit page" : "Audit website"}
        </button>
      </div>

      {mode === "site" && (
        <div className="space-y-1">
          <label htmlFor="extra" className="text-sm font-medium text-slate-700">
            Extra pages <span className="font-normal text-slate-500">(optional, one per line)</span>
          </label>
          <textarea
            id="extra"
            rows={3}
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            placeholder={"/dashboard\n/upload\n/settings/profile"}
            aria-describedby="extra-help"
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 font-mono text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
          />
          <p id="extra-help" className="text-xs text-slate-500">
            FixMyUI follows links automatically. Add pages that are only reachable by buttons.{" "}
            {server.publicMode ? (
              <>This free demo audits up to {server.maxSitePages} pages and only public pages (no logins).</>
            ) : (
              <>
                For pages behind a login, first run{" "}
                <code className="rounded bg-slate-100 px-1">npm run login -- your-site.com</code> in the API folder.
              </>
            )}
          </p>
        </div>
      )}

      {error && (
        <p id="url-error" role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}
