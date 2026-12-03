/**
 * Pure helpers that decide which links the crawler should follow.
 * Kept free of Playwright so they are easy to unit test.
 */

// Links that would download a file instead of opening a page
const FILE_EXTENSIONS =
  /\.(pdf|zip|rar|7z|gz|tar|exe|dmg|msi|apk|jpg|jpeg|png|gif|webp|svg|ico|mp3|mp4|mov|avi|webm|csv|xlsx?|docx?|pptx?|json|xml|txt)$/i;

// Links we must never click while logged in: they could sign you out or change/delete data
const DANGEROUS_WORDS = /(log-?out|sign-?out|logoff|delete|remove|destroy|unsubscribe|deactivate)/i;

/** Turns a URL into one canonical form so /about and /about/#team count as the same page. */
export function canonicalPageUrl(u: URL): string {
  const copy = new URL(u.toString());
  copy.hash = "";
  if (copy.pathname.length > 1 && copy.pathname.endsWith("/")) copy.pathname = copy.pathname.slice(0, -1);
  return copy.toString();
}

/** Returns true when a link is safe and worth auditing as a page of the same website. */
export function isCrawlable(link: URL, origin: string): boolean {
  if (link.protocol !== "http:" && link.protocol !== "https:") return false; // mailto:, tel:, javascript:
  if (link.origin !== origin) return false; // other websites are out of scope
  if (FILE_EXTENSIONS.test(link.pathname)) return false;
  if (DANGEROUS_WORDS.test(link.pathname + link.search)) return false;
  return true;
}

/**
 * Takes raw href values found on a page and returns the unique, crawlable,
 * canonical page URLs (in the order they were found).
 */
export function filterLinks(hrefs: string[], pageUrl: string, origin: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const href of hrefs) {
    if (!href || href.startsWith("#")) continue;
    let link: URL;
    try {
      link = new URL(href, pageUrl); // resolves relative links like "/about" or "../pricing"
    } catch {
      continue;
    }
    if (!isCrawlable(link, origin)) continue;
    const key = canonicalPageUrl(link);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}
