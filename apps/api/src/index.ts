import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { config } from "./config.js";
import { router } from "./routes.js";
import { runMigrations } from "./schema.js";
import { resumeUnfinishedAudits } from "./audit/queue.js";
import { resumeUnfinishedSites } from "./audit/siteQueue.js";

const app = express();
// On Render/Vercel-style hosts requests pass through a proxy; this makes req.ip the real visitor IP
app.set("trust proxy", 1);

app.use(cors({ origin: config.webOrigin }));
app.use(express.json({ limit: "50kb" }));

app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/api", router);

// One place that turns unexpected errors into a clean JSON response
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  const message = err instanceof Error ? err.message : "Something went wrong";
  res.status(500).json({ error: message });
});

app.listen(config.port, async () => {
  console.log(`🚀 FixMyUI API running on http://localhost:${config.port}${config.publicMode ? " (public mode)" : ""}`);
  try {
    if (config.migrateOnStart) {
      await runMigrations();
      console.log("✅ Database schema is ready");
    }
    await resumeUnfinishedAudits();
    await resumeUnfinishedSites();
  } catch (err) {
    console.error("Could not reach the database. Is PostgreSQL running and did you run `npm run migrate`?");
    console.error(err instanceof Error ? err.message : err);
  }
});
