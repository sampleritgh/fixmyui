function tone(score: number) {
  if (score >= 90) return { ring: "stroke-green-600", text: "text-green-700", label: "Good" };
  if (score >= 50) return { ring: "stroke-amber-500", text: "text-amber-700", label: "Needs work" };
  return { ring: "stroke-red-600", text: "text-red-700", label: "Poor" };
}

export function ScoreCard({ label, score, previous }: { label: string; score: number | null; previous?: number | null }) {
  const value = score ?? 0;
  const t = tone(value);
  const r = 34;
  const circumference = 2 * Math.PI * r;
  const delta = previous != null && score != null ? score - previous : null;

  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-5">
      <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={`${label} score ${value} out of 100`}>
        <circle cx="44" cy="44" r={r} className="fill-none stroke-slate-100" strokeWidth="8" />
        <circle
          cx="44"
          cy="44"
          r={r}
          className={`fill-none ${t.ring}`}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          transform="rotate(-90 44 44)"
        />
        <text x="44" y="50" textAnchor="middle" className={`fill-current text-xl font-bold ${t.text}`}>
          {score ?? "–"}
        </text>
      </svg>
      <p className="mt-2 font-semibold">{label}</p>
      <p className={`text-xs ${t.text}`}>{t.label}</p>
      {delta !== null && delta !== 0 && (
        <p className={`mt-1 text-xs font-medium ${delta > 0 ? "text-green-700" : "text-red-700"}`}>
          {delta > 0 ? "▲" : "▼"} {Math.abs(delta)} vs last audit
        </p>
      )}
    </div>
  );
}
