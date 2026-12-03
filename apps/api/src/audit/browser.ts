import { chromium, type Browser, type LaunchOptions } from "playwright";
import { config } from "../config.js";

/**
 * Chrome flags that cut memory use. Free cloud servers (Render: 512 MB RAM) restart
 * the app when it goes over the limit, so every MB counts.
 */
const LOW_MEMORY_ARGS = [
  "--disable-dev-shm-usage", // Docker's /dev/shm is tiny; use /tmp instead (prevents crashes)
  "--disable-gpu", // no graphics card on a server
  "--no-zygote", // skip the helper process Chrome uses to start renderers faster
  "--renderer-process-limit=1", // one renderer process instead of one per site
  "--disable-site-isolation-trials",
  // Site isolation runs every cross-site iframe (ads, widgets) in its own process: big RAM cost
  "--disable-features=site-per-process,IsolateOrigins,Translate,BackForwardCache,MediaRouter,OptimizationHints",
  "--disable-extensions",
  "--disable-background-networking",
  "--disable-component-update",
  "--mute-audio",
  "--no-first-run",
  "--js-flags=--max-old-space-size=256", // cap the page's JavaScript heap
];

/**
 * Only one Chrome at a time in public mode. A whole-site crawl and a page audit
 * could otherwise each open a browser at the same moment and double the memory.
 * Works like a queue: the next launch waits until the previous browser is closed.
 */
let lockTail: Promise<void> = Promise.resolve();

function acquireLock(): Promise<() => void> {
  let release!: () => void;
  const next = new Promise<void>((resolve) => (release = resolve));
  const ready = lockTail.then(() => release);
  lockTail = lockTail.then(() => next);
  return ready;
}

/** Starts Chrome with the shared low-memory settings. Always close it with browser.close(). */
export async function launchBrowser(options: LaunchOptions = {}): Promise<Browser> {
  const useLock = config.publicMode && options.headless !== false;
  const release = useLock ? await acquireLock() : () => {};
  try {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || undefined,
      // --single-process merges Chrome's helper processes into one: saves ~80 MB.
      // Only on the small public server; on a laptop the normal mode is more stable.
      args: config.publicMode ? [...LOW_MEMORY_ARGS, "--single-process"] : LOW_MEMORY_ARGS,
      ...options,
    });
    let released = false;
    const free = () => {
      if (!released) {
        released = true;
        release();
      }
    };
    // Free the lock when the browser closes, or if Chrome crashes
    browser.on("disconnected", free);
    const originalClose = browser.close.bind(browser);
    browser.close = async (...args: Parameters<Browser["close"]>) => {
      try {
        await originalClose(...args);
      } finally {
        free();
      }
    };
    return browser;
  } catch (err) {
    release();
    throw err;
  }
}

/** Resource types we skip in public mode: videos/audio are big and don't affect accessibility. */
export const SKIPPED_RESOURCE_TYPES = new Set(["media"]);
