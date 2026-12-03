/**
 * Save a login session for a website so FixMyUI can audit pages behind a login.
 *
 *   npm run login -- https://your-site.com/login
 *
 * 1. A real browser window opens on that page.
 * 2. You log in by hand (FixMyUI never sees or stores your password).
 * 3. Come back to this terminal and press Enter.
 * 4. The cookies/localStorage are saved to sessions/<host>.json.
 */
import fs from "node:fs/promises";
import readline from "node:readline/promises";
import { launchBrowser } from "./audit/browser.js";
import { normalizeUrl } from "./audit/urlGuard.js";
import { SESSION_DIR, sessionFileFor } from "./audit/sessions.js";

async function main() {
  const input = process.argv[2];
  if (!input) {
    console.error("Usage: npm run login -- https://your-site.com/login");
    process.exit(1);
  }
  const url = normalizeUrl(input);

  const browser = await launchBrowser({ headless: false }); // visible window so you can type your password yourself
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  await page.goto(url.toString());

  console.log("\nA browser window opened. Log in there (like you normally do).");
  console.log("When you can see your dashboard / home page, come back here.");
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  await rl.question("Press Enter to save the session... ");
  rl.close();

  // Save the session for the host you ended up on (login pages sometimes redirect)
  const host = new URL(page.url()).host || url.host;
  await fs.mkdir(SESSION_DIR, { recursive: true });
  const file = sessionFileFor(host);
  await context.storageState({ path: file });
  await browser.close();

  console.log(`\nSaved session for ${host} -> ${file}`);
  console.log("Whole-site audits of this website will now run as a logged-in user.");
  console.log("Logged out or session expired? Just run this command again.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
