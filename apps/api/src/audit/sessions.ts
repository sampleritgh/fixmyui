import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";

/**
 * A "session" is the cookies + localStorage saved after you log in once
 * (by running `npm run login -- <url>`). Playwright can load it so audits
 * see the pages a logged-in user sees.
 *
 * These files are like a password: anyone with them is logged in as you.
 * The folder is in .gitignore so it never goes to GitHub.
 */
export const SESSION_DIR = path.resolve(process.cwd(), "sessions");

/** One file per website, e.g. sessions/test.example.com.json */
export function sessionFileFor(host: string): string {
  const safe = host.toLowerCase().replace(/[^a-z0-9.-]/g, "_");
  return path.join(SESSION_DIR, `${safe}.json`);
}

/** Returns the saved session file for this website, or undefined when you never logged in. */
export function findSession(url: string): string | undefined {
  if (config.publicMode) return undefined; // never use saved logins on the public demo
  const file = sessionFileFor(new URL(url).host);
  return fs.existsSync(file) ? file : undefined;
}
