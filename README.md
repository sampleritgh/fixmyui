# FixMyUI

**An AI-powered website auditor.** Paste any URL: FixMyUI opens it in a real browser, finds accessibility, performance and SEO problems, scores the page, and uses AI (free Groq/Gemini/Ollama, or Claude) to explain each issue and write the corrected code.

![Report page](docs/screenshots/report.png)

![Whole-website report](docs/screenshots/site-report.png)

## Features

- **Real-browser audits** with Playwright (headless Chromium)
- **Accessibility (WCAG 2.2)** checks with axe-core, one issue per failing element, sorted by severity
- **Performance metrics**: Largest Contentful Paint, TTFB, load time, page weight, request count
- **SEO checks**: title, meta description, single `<h1>`, `lang`, canonical, viewport
- **Scores out of 100** for accessibility, performance and SEO, with **before/after comparison** against the previous audit of the same URL
- **AI fixes**: plain-English explanation + corrected HTML/JSX for each issue (cached in the database, so you never pay twice for the same fix)
- **Whole-website audits**: a same-origin crawler finds up to 30 pages (skipping logout/delete links and file downloads), audits each one, and groups **issues repeated across pages** so a shared component gets fixed once
- **Logged-in pages**: `npm run login -- <url>` opens a browser, you log in yourself, and the saved session (Playwright `storageState`) lets audits see what a logged-in user sees
- **Background job queue**: the API answers instantly and the browser runs in the background; the UI polls for progress
- **SSRF protection**: private/internal addresses (localhost, 10.x, 192.168.x, cloud metadata) are blocked, including after redirects
- **Production mode** (`PUBLIC_MODE=true`): per-visitor rate limits, a daily AI-fix cap to protect the free quota, saved logins disabled, screenshots stored in Postgres (free hosts wipe their disk), Docker image with Chromium
- **CI** on every push: typecheck, unit tests, production build

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS |
| Backend | Node.js, Express, TypeScript, Zod validation |
| Browser automation | Playwright + axe-core |
| Database | PostgreSQL 16 (raw SQL with `pg`, JSONB for metrics) |
| AI | Pluggable: Groq / Gemini free tiers, Ollama (local), or Claude |
| DevOps | Docker Compose, GitHub Actions, Vitest |

## Architecture

```
 Browser (Next.js UI)
     │  POST /api/audits {url}          GET /api/audits/:id (poll every 2s)
     ▼
 Express API ──► URL guard (SSRF) ──► INSERT audit (status=queued) ──► in-memory job queue
                                                                           │
                                                                           ▼
                                                     Playwright: open page → inject axe-core
                                                     → collect perf + SEO → screenshot
                                                                           │
                                                                           ▼
                                                     Score → save audit + issues (transaction)

 POST /api/issues/:id/fix ──► cached? return it : AI provider (Groq/Gemini/Ollama/Claude) → save explanation + fixed code
```

## API

| Method | Path | What it does |
|---|---|---|
| `POST` | `/api/audits` | Body `{ "url": "example.com" }` → `202 { id, status: "queued" }` |
| `GET` | `/api/audits` | Latest 50 audits |
| `GET` | `/api/audits/:id` | Full report, issues, and previous audit scores for the same URL |
| `POST` | `/api/sites` | Body `{ "url", "maxPages": 1-30, "extraUrls": ["/dashboard"] }` → crawl + audit every page |
| `GET` | `/api/sites` | Latest whole-site audits with average scores |
| `GET` | `/api/sites/:id` | Progress, average scores, issues repeated across pages, and every page |
| `POST` | `/api/issues/:id/fix` | AI explanation + corrected code for one issue |
| `GET` | `/api/audits/:id/screenshot` | JPEG screenshot of the audited page |
| `GET` | `/api/config` | Limits the frontend should show (public mode, max pages) |
| `GET` | `/health` | Health check |

## Run it locally

See **[SETUP.md](SETUP.md)** for the full step-by-step guide. Short version:

```bash
docker compose up -d                       # PostgreSQL
cd apps/api && cp .env.example .env && npm install && npx playwright install chromium && npm run migrate && npm run dev
cd apps/web && cp .env.example .env.local && npm install && npm run dev
```

Open http://localhost:3000.

## Tests

```bash
cd apps/api && npm test       # scoring, URL guard, crawler link filtering, rate limiter, AI response parsing
```

## Roadmap

- [x] Free deployment: Vercel + Render (Docker) + Neon. See **[DEPLOY.md](DEPLOY.md)**
- [ ] GitHub Action: audit preview deployments on every pull request and comment the scores
- [ ] Lighthouse integration for full performance scoring
- [x] Multi-page crawl with logged-in sessions
- [ ] User accounts and saved projects
- [ ] Redis-backed queue (BullMQ) for horizontal scaling
