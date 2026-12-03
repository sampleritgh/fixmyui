"use client";

import { useState } from "react";
import { api, type Issue } from "@/lib/api";

const IMPACT_STYLE: Record<string, string> = {
  critical: "bg-red-100 text-red-800",
  serious: "bg-orange-100 text-orange-800",
  moderate: "bg-amber-100 text-amber-800",
  minor: "bg-slate-100 text-slate-700",
};

export function IssueCard({ issue }: { issue: Issue }) {
  const [fix, setFix] = useState(
    issue.ai_fixed_code ? { explanation: issue.ai_explanation ?? "", fixedCode: issue.ai_fixed_code } : null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function onGenerate() {
    setLoading(true);
    setError(null);
    try {
      const result = await api.generateFix(issue.id);
      setFix({ explanation: result.explanation, fixedCode: result.fixedCode });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate a fix");
    } finally {
      setLoading(false);
    }
  }

  async function onCopy() {
    if (!fix) return;
    await navigator.clipboard.writeText(fix.fixedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${IMPACT_STYLE[issue.impact ?? "minor"]}`}>
          {issue.impact ?? "minor"}
        </span>
        <code className="text-xs text-slate-500">{issue.rule_id}</code>
      </div>
      <h3 className="mt-2 font-semibold">{issue.help}</h3>
      <p className="mt-1 text-sm text-slate-600">{issue.description}</p>

      <p className="mt-3 text-xs font-medium uppercase tracking-wide text-slate-500">Failing element</p>
      <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
        <code>{issue.html}</code>
      </pre>
      <p className="mt-1 text-xs text-slate-500">
        Selector: <code>{issue.selector}</code> ·{" "}
        <a href={issue.help_url} target="_blank" rel="noreferrer" className="text-brand-600 underline">
          Learn more
        </a>
      </p>

      {!fix && (
        <button
          onClick={onGenerate}
          disabled={loading}
          className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {loading ? "Asking AI…" : "✨ Generate AI fix"}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {fix && (
        <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-4">
          <p className="text-sm font-semibold text-green-900">AI fix</p>
          <p className="mt-1 text-sm text-green-900">{fix.explanation}</p>
          <div className="mt-3 flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wide text-green-900">Corrected code</p>
            <button onClick={onCopy} className="text-xs font-semibold text-green-900 underline">
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
          <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-green-200">
            <code>{fix.fixedCode}</code>
          </pre>
        </div>
      )}
    </article>
  );
}
