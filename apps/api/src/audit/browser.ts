import { chromium, type LaunchOptions } from "playwright";

/**
 * One place that starts Chrome, so every part of the app uses the same settings.
 * --disable-dev-shm-usage: Docker containers have a tiny /dev/shm; without this flag
 * Chrome can crash on small cloud servers.
 */
export function launchBrowser(options: LaunchOptions = {}) {
  return chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ["--disable-dev-shm-usage"],
    ...options,
  });
}
