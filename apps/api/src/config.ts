import "dotenv/config";

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === "") {
    throw new Error(`Missing environment variable: ${name}. Copy .env.example to .env and fill it in.`);
  }
  return value;
}

const num = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/**
 * PUBLIC_MODE=true is for the deployed demo that anyone on the internet can use:
 * - login sessions are ignored (a saved session must never be shared with strangers)
 * - smaller limits so one visitor can't use up the free server or the free AI quota
 */
const publicMode = process.env.PUBLIC_MODE === "true";

export const config = {
  port: num("PORT", 4000),
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  aiProvider: (process.env.AI_PROVIDER ?? "groq").toLowerCase(),
  aiApiKey: process.env.AI_API_KEY ?? "",
  aiModel: process.env.AI_MODEL ?? "",
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
  auditConcurrency: num("AUDIT_CONCURRENCY", publicMode ? 1 : 2),
  publicMode,
  // Max pages one whole-website audit may crawl
  maxSitePages: Math.min(30, num("MAX_SITE_PAGES", publicMode ? 5 : 30)),
  // How long to wait for a page to load (slow free servers need more time)
  pageTimeoutMs: num("PAGE_TIMEOUT_MS", 45_000),
  // Rate limits per visitor (IP address); generous locally, strict in public mode
  auditsPerHour: num("AUDITS_PER_HOUR", publicMode ? 10 : 1000),
  aiFixesPerDay: num("AI_FIXES_PER_DAY", publicMode ? 20 : 10_000),
  // Create/update tables when the server starts (useful on hosts where you can't run commands)
  migrateOnStart: process.env.MIGRATE_ON_START === "true",
};
