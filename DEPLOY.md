# Deploy FixMyUI for free (Neon + Render + Vercel)

At the end you'll have a public link like `https://fixmyui.vercel.app` that anyone can open. **Cost: ₹0, no credit card.**

| Part | Runs on | Why this one |
|---|---|---|
| Database (PostgreSQL) | **Neon** free plan | Permanent free Postgres. (Render's free database is deleted after 30 days.) |
| API + Chrome (Playwright) | **Render** free web service | Can run a Docker container with a real browser inside. Vercel can't. |
| Website (Next.js) | **Vercel** Hobby plan | Made by the Next.js team; the easiest place to host Next.js. |

```
Visitor ──► Vercel (website) ──► Render (API + Chrome) ──► Neon (database)
                                        └──► Groq (AI fixes)
```

**Trade-off of free hosting:** Render puts the API to sleep after 15 minutes without visitors. The next visitor waits about a minute while it wakes up (the home page shows a "Waking up the free server…" message). Audits are also slower than on your laptop because the free server has very little CPU.

---

## Part 0: Update your laptop copy and push to GitHub

1. Extract the new `fixmyui.zip` into `C:\temp\fixmyui-new`.
2. Copy `apps`, `docs`, `DEPLOY.md`, `README.md` and `SETUP.md` into `C:\projects\fixmyui` and choose **Replace**. Your `.env` stays (it isn't in the zip).
3. Screenshots now live in the database, so add the new column:
   ```powershell
   cd C:\projects\fixmyui\apps\api
   npm run migrate
   ```
4. Push the changes:
   ```powershell
   cd C:\projects\fixmyui
   git add .
   git status
   git commit -m "Production mode: rate limits, DB screenshots, Dockerfile"
   git push
   ```
   Check in `git status` that `.env` is NOT listed.

**Why first:** Render and Vercel both build straight from your GitHub repo, so GitHub must have the latest code.

---

## Part 1: Database on Neon (5 min)

1. Go to https://neon.com and sign in with GitHub.
2. Click **New project**.
   - **Project name:** `fixmyui`
   - **Postgres version:** leave the default.
   - **Region:** **AWS Asia Pacific (Singapore)**. **Why:** pick the region closest to where the API will run (we'll choose Singapore on Render too). A far-away database makes every query slow.
3. Click **Create project**.
4. On the project dashboard, click **Connect**. Copy the **connection string**. It looks like:
   ```
   postgresql://neondb_owner:xxxxxxxx@ep-something.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```
   Keep it somewhere safe for Part 2. **It contains the database password, so never share it or commit it.**

You don't need to create tables: the API creates them automatically on its first start (`MIGRATE_ON_START=true`).

---

## Part 2: API on Render (15 min, then 5–10 min first build)

1. Go to https://render.com and sign in with GitHub.
2. Click **+ New** → **Web Service**.
3. Choose **Git Provider → GitHub** and select **sampleritgh/fixmyui**. If it isn't listed, click "Configure account" and give Render access to that repo.
4. Fill in the form:

   | Field | Value | Why |
   |---|---|---|
   | Name | `fixmyui-api` | Becomes your URL: `fixmyui-api.onrender.com` |
   | Language / Runtime | **Docker** | Uses `apps/api/Dockerfile`, which installs Chrome |
   | Branch | `main` | |
   | Region | **Singapore** | Same region as the Neon database |
   | Root Directory | `apps/api` | The API lives in this folder of the repo |
   | Instance Type | **Free** | ₹0 |

5. Under **Environment Variables**, click **Add Environment Variable** for each row:

   | Key | Value |
   |---|---|
   | `DATABASE_URL` | your Neon connection string from Part 1 |
   | `PUBLIC_MODE` | `true` |
   | `MIGRATE_ON_START` | `true` |
   | `AI_PROVIDER` | `groq` |
   | `AI_API_KEY` | your Groq key (`gsk_...`) |
   | `AI_MODEL` | `openai/gpt-oss-120b` |
   | `PAGE_TIMEOUT_MS` | `90000` |
   | `WEB_ORIGIN` | `http://localhost:3000` for now (you'll change this in Part 4) |

   What these do:
   - **`PUBLIC_MODE=true`** turns on the safety settings for a public site: saved logins are ignored, max 5 pages per website audit, 10 audits per hour and 20 AI fixes per day per visitor, one audit at a time.
   - **`MIGRATE_ON_START=true`** creates the tables when the server starts, because on the free plan you can't run `npm run migrate` on Render.
   - **`PAGE_TIMEOUT_MS=90000`** gives pages 90 seconds to load, because the free server is slow.

   Secrets go here, in Render's settings, **never** in the code. That's why `.env` is in `.gitignore`.

6. Open **Advanced** and set **Health Check Path** to `/health`. **Why:** Render calls this URL to know the server started correctly.
7. Click **Deploy Web Service**. The first build takes 5–10 minutes because it downloads Chrome. Watch the logs. Success looks like:
   ```
   🚀 FixMyUI API running on http://localhost:10000 (public mode)
   ✅ Database schema is ready
   ```
   (Render picks its own port, 10000. That's normal.)
8. Copy your API URL from the top of the page, e.g. `https://fixmyui-api.onrender.com`. Open `https://fixmyui-api.onrender.com/health` in your browser. You should see `{"ok":true}`.

---

## Part 3: Website on Vercel (5 min)

1. Go to https://vercel.com and sign in with GitHub.
2. Click **Add New…** → **Project**, find **fixmyui**, and click **Import**.
3. Fill in:

   | Field | Value | Why |
   |---|---|---|
   | Root Directory | click **Edit** → choose `apps/web` | The website lives in this folder |
   | Framework Preset | **Next.js** (detected automatically) | |

4. Open **Environment Variables** and add:

   | Key | Value |
   |---|---|
   | `NEXT_PUBLIC_API_URL` | your Render URL, e.g. `https://fixmyui-api.onrender.com` (**no `/` at the end**) |

   **Why:** this tells the website where the API is. Variables starting with `NEXT_PUBLIC_` are built into the website, so if you ever change it, click **Redeploy** in Vercel.
5. Click **Deploy** (about 1–2 minutes). You get a URL like `https://fixmyui-sampleritgh.vercel.app`. Copy it.

---

## Part 4: Connect them (2 min)

The API only accepts requests from the website address in `WEB_ORIGIN`. This is called **CORS**. It stops other websites from using your API through visitors' browsers.

1. In Render, open `fixmyui-api` → **Environment**.
2. Change `WEB_ORIGIN` to your Vercel URL, e.g. `https://fixmyui-sampleritgh.vercel.app` (**no `/` at the end**).
3. Click **Save, rebuild, and deploy**, then wait until it shows **Live**.

---

## Part 5: Test it 🎉

1. Open your Vercel URL. If you see "Waking up the free server…", wait about a minute.
2. Run a **Single page** audit of `example.com`. It may take 30–90 seconds on the free server.
3. Run a **Whole website** audit of `pypi.org`. The page dropdown only offers **Up to 5 pages** (the public limit).
4. Click **Generate AI fix**. You should get the green box.

Then:
- On GitHub, open your repo → ⚙️ next to **About** → paste the Vercel URL into **Website** → Save. Now your repo shows the live link.
- Add the link to your resume and LinkedIn.

**Updating later:** every `git push` to `main` makes Render and Vercel rebuild automatically.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Website says **"Failed to fetch"** | (1) The API is asleep: wait a minute and refresh. (2) `WEB_ORIGIN` in Render doesn't exactly match the Vercel URL (check `https`, and no `/` at the end). (3) `NEXT_PUBLIC_API_URL` in Vercel is wrong: fix it, then **Redeploy**. |
| Render build fails at `playwright install` | Click **Manual Deploy → Clear build cache & deploy**. This is usually a temporary download problem. |
| Render log: `connect ... ENOTFOUND` or SSL error | The `DATABASE_URL` value is wrong. Copy it again from Neon (keep `?sslmode=require` at the end). |
| Render log: **out of memory** / audits crash | The free server has 512 MB. Keep `PUBLIC_MODE=true` (one audit at a time). Big, heavy websites may still fail. Try smaller sites. |
| Audit fails with **Timeout** | The site is slow or blocks bots. Try another site, or set `PAGE_TIMEOUT_MS` to `120000`. |
| "Free demo limit reached" | That's the rate limit working. Wait, or raise `AUDITS_PER_HOUR` / `AI_FIXES_PER_DAY` in Render. |
| The first visit takes ~1 minute | Normal for Render's free plan (it sleeps after 15 minutes idle). Before an interview demo, open your site 5 minutes early to wake it up. |

## Safety checklist before sharing the link

- [ ] `PUBLIC_MODE=true` on Render (never use saved logins on a public server)
- [ ] `.env` is not on GitHub (look through your repo files on github.com)
- [ ] The Groq key and Neon password exist only in Render's environment settings
- [ ] You have **not** audited your company's private/test site on the public deployment
