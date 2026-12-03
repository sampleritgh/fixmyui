export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export type AuditStatus = "queued" | "running" | "done" | "failed";

export interface Issue {
  id: number;
  rule_id: string;
  impact: "critical" | "serious" | "moderate" | "minor" | null;
  help: string;
  description: string;
  help_url: string;
  selector: string;
  html: string;
  failure_summary: string;
  ai_explanation: string | null;
  ai_fixed_code: string | null;
}

export interface PerfMetrics {
  ttfbMs: number | null;
  domContentLoadedMs: number | null;
  loadMs: number | null;
  lcpMs: number | null;
  transferKb: number;
  requests: number;
}

export interface SeoChecks {
  hasTitle: boolean;
  hasMetaDescription: boolean;
  h1Count: number;
  hasLang: boolean;
  hasCanonical: boolean;
  hasViewport: boolean;
}

export interface Audit {
  id: string;
  url: string;
  final_url: string | null;
  page_title: string | null;
  status: AuditStatus;
  error: string | null;
  accessibility_score: number | null;
  performance_score: number | null;
  seo_score: number | null;
  perf: PerfMetrics | null;
  seo: SeoChecks | null;
  has_screenshot: boolean;
  created_at: string;
  issues: Issue[];
  previous: { id: string; accessibility_score: number; performance_score: number; seo_score: number; created_at: string } | null;
}

export interface AuditSummary {
  id: string;
  url: string;
  page_title: string | null;
  status: AuditStatus;
  accessibility_score: number | null;
  performance_score: number | null;
  seo_score: number | null;
  issue_count: number;
  created_at: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export interface ServerConfig {
  publicMode: boolean;
  maxSitePages: number;
}

export const api = {
  config: () => request<ServerConfig>("/api/config"),
  health: () => fetch(`${API_URL}/health`, { cache: "no-store" }).then((r) => r.ok),
  createAudit: (url: string) =>
    request<{ id: string; status: AuditStatus }>("/api/audits", { method: "POST", body: JSON.stringify({ url }) }),
  getAudit: (id: string) => request<Audit>(`/api/audits/${id}`),
  listAudits: () => request<AuditSummary[]>("/api/audits"),
  generateFix: (issueId: number) =>
    request<{ explanation: string; fixedCode: string; cached: boolean }>(`/api/issues/${issueId}/fix`, { method: "POST" }),
};

// ---------------------------------------------------------------------------
// Whole-site audits
// ---------------------------------------------------------------------------

export type SiteStatus = "discovering" | "auditing" | "done" | "failed";

export interface SitePage {
  id: string;
  url: string;
  final_url: string | null;
  page_title: string | null;
  status: AuditStatus;
  error: string | null;
  accessibility_score: number | null;
  performance_score: number | null;
  seo_score: number | null;
  perf: PerfMetrics | null;
  issue_count: number;
}

export interface CommonIssue {
  rule_id: string;
  impact: Issue["impact"];
  help: string;
  help_url: string;
  page_count: number;
  element_count: number;
  sample_issue_id: number;
  sample_audit_id: string;
}

export interface SiteAudit {
  id: string;
  start_url: string;
  max_pages: number;
  status: SiteStatus;
  logged_in: boolean;
  pages_found: number;
  error: string | null;
  note: string | null;
  created_at: string;
  finished_at: string | null;
  pages: SitePage[];
  averages: {
    accessibility: number | null;
    performance: number | null;
    seo: number | null;
    lcpMs: number | null;
    loadMs: number | null;
    transferKb: number | null;
  };
  commonIssues: CommonIssue[];
  progress: { done: number; total: number };
}

export interface SiteSummary {
  id: string;
  start_url: string;
  status: SiteStatus;
  logged_in: boolean;
  pages_found: number;
  accessibility_score: number | null;
  performance_score: number | null;
  seo_score: number | null;
  created_at: string;
}

export const siteApi = {
  create: (url: string, maxPages: number, extraUrls: string[]) =>
    request<{ id: string; status: SiteStatus }>("/api/sites", {
      method: "POST",
      body: JSON.stringify({ url, maxPages, extraUrls }),
    }),
  get: (id: string) => request<SiteAudit>(`/api/sites/${id}`),
  list: () => request<SiteSummary[]>("/api/sites"),
};
