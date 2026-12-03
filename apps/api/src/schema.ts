import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db.js";

// Works from both src/ (npm run dev) and dist/ (production build): both sit next to db/
const here = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(here, "../db/schema.sql");

/** Creates/updates tables. Safe to run every time: schema.sql only adds what is missing. */
export async function runMigrations() {
  const sql = await fs.readFile(schemaPath, "utf8");
  await pool.query(sql);
}
