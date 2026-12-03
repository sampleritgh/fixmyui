# FixMyUI: Step-by-step setup guide (Windows)

Follow these steps in order. Each step says what to do and how to check it worked.
Total time: about 45–60 minutes the first time.

---

## Step 1: Install the tools (one time)

| Tool | Download | Check it works (in a new terminal) |
|---|---|---|
| **Node.js 20 LTS** | https://nodejs.org (pick "LTS") | `node -v` → `v20.x` |
| **Git** | https://git-scm.com/download/win | `git --version` |
| **VS Code** | https://code.visualstudio.com | open it |
| **PostgreSQL 16** (choose ONE option below) | | |

### PostgreSQL: choose ONE

**Option A (easier on most laptops): install PostgreSQL directly**
1. Download from https://www.postgresql.org/download/windows/ → "Download the installer" → version 16.
2. Run the installer. Keep the default port **5432**. Set a password for the `postgres` user and **write it down**.
3. You can untick "Stack Builder" at the end.
4. Open **SQL Shell (psql)** from the Start menu, press Enter for each default, type your password, then run:
   ```sql
   CREATE USER fixmyui WITH PASSWORD 'fixmyui';
   CREATE DATABASE fixmyui OWNER fixmyui;
   ```
   You should see `CREATE ROLE` and `CREATE DATABASE`.

**Option B: Docker Desktop**
1. Install Docker Desktop from https://www.docker.com/products/docker-desktop (it needs WSL 2; the installer guides you).
2. In the project folder run: `docker compose up -d`
3. Check: `docker ps` shows `fixmyui-db`.

---

## Step 2: Get the project onto your laptop

1. Unzip `fixmyui.zip` into a folder, e.g. `C:\Projects\fixmyui`.
2. Open VS Code → **File → Open Folder** → choose `fixmyui`.
3. Open a terminal in VS Code: **Terminal → New Terminal**.

---

## Step 3: Start the backend (API)

In the VS Code terminal:

```powershell
cd apps\api
copy .env.example .env
npm install
npx playwright install chromium
npm run migrate
npm run dev
```

What each line does:
- `copy .env.example .env`: creates your settings file (edit it in VS Code if your database password differs).
- `npm install`: downloads the libraries (Express, Playwright, axe-core, pg, Claude SDK…).
- `npx playwright install chromium`: downloads the headless browser used for audits (~150 MB).
- `npm run migrate`: creates the `audits` and `issues` tables. You should see **✅ Database schema is ready**.
- `npm run dev`: starts the API. You should see **🚀 FixMyUI API running on http://localhost:4000**.

✅ **Check:** open http://localhost:4000/health in Chrome → `{"ok":true}`

> Leave this terminal running.

---

## Step 4: Start the frontend (website)

Open a **second** terminal (click the **+** in the terminal panel):

```powershell
cd apps\web
copy .env.example .env.local
npm install
npm run dev
```

✅ **Check:** open http://localhost:3000. You'll see the FixMyUI home page.

---

## Step 5: Run your first audit

1. Type a real website, e.g. `pypi.org` or your college website, and click **Audit website**.
2. Wait 10–40 seconds. The page updates by itself.
3. You'll see 3 scores, performance metrics, SEO checks, a screenshot and the list of accessibility issues.
4. Click **History** to see all audits.

---

## Step 6: Turn on AI fixes (FREE, no money needed)

The audit itself is always free. The **✨ Generate AI fix** button needs an AI provider. Pick a free one:

**Option 1: Groq (recommended: free, no credit card)**
1. Go to https://console.groq.com → sign up with Google → **API Keys** → **Create API Key** → copy it.
2. Open `apps\api\.env` and set:
   ```
   AI_PROVIDER=groq
   AI_API_KEY=gsk_...your key...
   ```
   If the free limit is reached, the app shows "Free AI limit reached, try again in a minute". You are never charged.

**Option 2: Google Gemini (free tier)**
1. Go to https://aistudio.google.com/apikey → **Create API key** → copy it. Don't add billing, so it stays free.
2. In `apps\api\.env`:
   ```
   AI_PROVIDER=gemini
   AI_API_KEY=...your key...
   ```
   Note: on Google's free tier, your prompts may be used to improve their products. That's fine for public website code.

**Option 3: Ollama (runs on your laptop, 100% free, no key, no internet needed)**
1. Install from https://ollama.com, then in a terminal: `ollama pull llama3.2`
2. In `apps\api\.env`:
   ```
   AI_PROVIDER=ollama
   ```
   Works only on your own laptop (good for development, not for the deployed site). It needs about 8 GB of RAM.

Then stop the API (`Ctrl + C`), start it again (`npm run dev`), and click **✨ Generate AI fix** on any issue.

Fixes are saved in the database, so the same issue never calls the AI twice. That saves your free quota.

⚠️ Never commit `.env` to GitHub. It's already in `.gitignore`.

---

## Step 7: Run the tests

```powershell
cd apps\api
npm test
```

✅ You should see **34 passed**.

---

## Step 8: Put it on GitHub

1. Create a new **public** repo on GitHub called `fixmyui` (don't add a README; we have one).
2. In the project root folder:
   ```powershell
   git init
   git add .
   git commit -m "FixMyUI: AI website accessibility and performance auditor"
   git branch -M main
   git remote add origin https://github.com/<your-username>/fixmyui.git
   git push -u origin main
   ```
3. On GitHub, open the **Actions** tab. The CI workflow runs the typecheck, tests and build automatically. A green tick means everything passed.
4. **Pin** the repo on your GitHub profile.

---

## Step 9: Audit a WHOLE website (and pages behind a login)

A single-page audit checks one URL. A **whole-website audit** finds the pages by itself and gives you one combined report.

**How it works (what happens behind the scenes):**
1. **Crawl:** FixMyUI opens your start URL, collects every link on the page, and visits those pages too (home first, then the pages it links to, and so on) until it reaches your page limit. **Why:** you don't have to type 20 URLs by hand.
2. **Safety rules:** it stays on the same website, skips file downloads (PDF, images, ZIP), and **never clicks links with logout / sign-out / delete / remove** in them. **Why:** when you're logged in, clicking "Delete" or "Logout" during a crawl could change real data or end your session.
3. **Audit:** each page found becomes a normal page audit, run in the background two at a time (`AUDIT_CONCURRENCY`).
4. **Combine:** the report shows average scores, the **issues repeated across pages** (fix these first: they usually come from one shared header/footer/layout component), and a table of every page sorted worst first.

### 9a. Update your copy of the project (one time)

1. Extract the new `fixmyui.zip` into a temporary folder, e.g. `C:\temp\fixmyui-new`.
2. Copy its `apps`, `docs` folders and the `SETUP.md`, `README.md` and `.gitignore` files into `C:\projects\fixmyui`. When Windows asks, choose **Replace the files in the destination**.
   **Why:** this updates the code but keeps your `.env` (it isn't in the zip) and your `node_modules` (no new packages were added, so no `npm install` is needed).
3. Stop both terminals (**Ctrl+C**), then in the API terminal:
   ```powershell
   cd C:\projects\fixmyui\apps\api
   npm run migrate
   npm run dev
   ```
   **Why `npm run migrate`:** the new feature needs a new table (`site_audits`) and a new column (`audits.site_audit_id`). Migrate runs `db/schema.sql`, which only adds what's missing (`IF NOT EXISTS`), so your old audits are safe.
4. In the web terminal:
   ```powershell
   cd C:\projects\fixmyui\apps\web
   npm run dev
   ```

### 9b. Audit a public website

1. Open http://localhost:3000 and click **Whole website**.
2. Type the start URL (e.g. `pypi.org`), choose **Up to 10 pages**, and click **Audit website**.
3. You'll see "Finding pages…", then a progress bar (e.g. 3 / 10). The scores fill in as pages finish. 10 pages take about 2–4 minutes.
4. Click **See example & AI fix** on a repeated issue to open one page where it happens and generate the fix.

**Extra pages box:** React/Angular apps often navigate with buttons (`onClick`) instead of `<a href>` links, and a crawler can only follow links. Type those pages here, one per line, e.g. `/dashboard` or `/upload`.

### 9c. Audit pages behind a login (like your work project)

FixMyUI can't type your password, and it shouldn't. Instead, **you log in once yourself** and FixMyUI saves the browser session (cookies), like the "remember me" in your own Chrome.

1. In a **third** terminal (keep the other two running):
   ```powershell
   cd C:\projects\fixmyui\apps\api
   npm run login -- https://your-site.com/login
   ```
   **What it does:** opens a real Chrome window on that page. The `--` tells npm "everything after this goes to the script, not to npm".
2. Log in in that window like you normally do (OTP too, if your site uses one).
3. When you see your dashboard, come back to the terminal and press **Enter**.
   It prints `Saved session for your-site.com -> ...\apps\api\sessions\your-site.com.json`.
4. Now run a **Whole website** audit for that site. The report shows a green **Logged in (saved session)** badge, and every page is audited as your logged-in user.
5. If the report shows a yellow message saying the session looks expired, sessions time out, just like they do in your browser. Run step 1 again.

⚠️ **Important before you audit your company's site:**
- **Ask your team lead first.** It's a company system; a crawler opening 30 pages is new traffic that someone should know about.
- **Use a test account**, never an admin account. FixMyUI skips logout/delete links, but a test account is the extra safety net.
- **Test-server speed ≠ live speed.** Test servers are usually slower and unoptimized, so treat performance scores there as a rough guide. Accessibility and SEO results are fully valid.
- **The files in `apps\api\sessions\` are like your password.** Anyone with that file is logged in as you. That's why the folder is in `.gitignore` (it never goes to GitHub). Delete the file when you're done.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `Missing environment variable: DATABASE_URL` | You skipped `copy .env.example .env` in `apps\api`. |
| `password authentication failed for user "fixmyui"` | The user/password in `.env` doesn't match what you created in Step 1. |
| `connect ECONNREFUSED 127.0.0.1:5432` | PostgreSQL isn't running. Option A: Start menu → Services → start "postgresql-x64-16". Option B: `docker compose up -d`. |
| `browserType.launch: Executable doesn't exist` | Run `npx playwright install chromium` inside `apps\api`. Or add `CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe` to `.env` to use your installed Chrome. |
| Audit fails with "Timeout" | The site is slow or blocks bots. Try another URL. |
| The frontend shows "Failed to fetch" | The API terminal isn't running, or `NEXT_PUBLIC_API_URL` in `apps\web\.env.local` is wrong. |
| `AI_API_KEY is not set` | Do Step 6, then restart the API. |
| `groq API error 404` / model not found | Free model names change. Pick a current model from the provider's model list and set `AI_MODEL=` in `.env`. |
| "Free AI limit reached" | You hit the free rate limit. Wait a minute (or until tomorrow for daily limits). |
| `relation "site_audits" does not exist` | You updated the code but didn't run `npm run migrate` in `apps\api` (Step 9a). |
| Whole-website audit finds only 1 page | The site navigates with buttons, not links, or it redirected you to the login page. Add pages in **Extra pages**, or save a login session (Step 9c). |
| `npm run login` opens no window | Run `npx playwright install chromium` in `apps\api`, or set `CHROME_PATH` in `.env`. |

---

## Your 4-week plan

### Week 1: Run it and understand it
- [ ] Get it running (Steps 1–8).
- [ ] Read the code in this order: `apps/api/src/index.ts` → `routes.ts` → `audit/queue.ts` → `audit/runAudit.ts` → `audit/score.ts` → `ai/generateFix.ts` → `apps/web/src/components/AuditReport.tsx`.
- [ ] For each file, write one line in your own words: *what it does and why*. Interviewers will ask.
- [ ] Audit 10 real websites (college, local businesses, Indian startups). Keep a list of the scores.

### Week 2: Make it yours (add one feature at a time and commit each)
- [ ] **Re-audit button** on the report page (calls `POST /api/audits` with the same URL → shows before/after).
- [ ] **Export report as PDF** (`window.print()` with a print stylesheet is enough).
- [ ] **Rate limiting** on `POST /api/audits` (e.g. 10 per hour per IP with `express-rate-limit`).
- [ ] A **Python microservice** (FastAPI) that scores colour-contrast issues and suggests accessible colours. This gives you real Python experience to talk about.

### Week 3: Deploy it (full guide: DEPLOY.md)
- [ ] Database on **Neon**, API on **Render** (Docker), website on **Vercel**. Follow **DEPLOY.md** step by step.
- [ ] Put the live link at the top of the README.

### Week 4: Show it off
- [ ] Record a 2-minute demo video (audit a site → generate AI fix → re-audit shows a higher score).
- [ ] Post on LinkedIn: "I built an AI tool that audits websites for accessibility. I tested it on 25 sites…" plus the video.
- [ ] Add it to your resume (below).

---

## Resume line (fill in your real numbers)

> **FixMyUI – AI Website Accessibility & Performance Auditor** | Next.js, TypeScript, Node.js, Express, PostgreSQL, Playwright, LLM APIs · [Live](https://…) · [GitHub](https://github.com/…)
> - Built a full-stack tool that audits live websites in a headless browser (Playwright + axe-core) and scores accessibility, performance (LCP, TTFB) and SEO.
> - Integrated LLMs (pluggable Groq/Gemini/Ollama/Claude providers) to explain each WCAG violation and generate corrected HTML/JSX, with database caching to avoid repeat API costs.
> - Added whole-site audits: a same-origin crawler (BFS, skips logout/delete links) audits up to 30 pages, including pages behind a login via saved browser sessions, and groups issues repeated across pages so a shared component is fixed once.
> - Designed a PostgreSQL schema and an asynchronous job queue so audits run in the background while the UI polls for progress; added SSRF protection against internal-network URLs.
> - Audited **XX** real websites, surfacing **XXX** accessibility issues; set up CI with GitHub Actions (typecheck, 34 unit tests, production build).

## How to explain it in an interview (30 seconds)

*"I built FixMyUI because I care about accessibility and performance in my frontend work. You give it a URL; the Node API queues a job, Playwright opens the page in headless Chrome, injects axe-core to find WCAG violations, and collects performance metrics like LCP. Results go into PostgreSQL. For each issue, an LLM explains the problem and generates the fixed code. I made the AI provider pluggable so it runs free on Groq or a local Ollama model, and I cache fixes to save quota. One real problem I hit: sites like GitHub block injected scripts with Content Security Policy, so I had to enable CSP bypass in the browser context. I also added SSRF protection so nobody can use the tool to probe internal networks."*
