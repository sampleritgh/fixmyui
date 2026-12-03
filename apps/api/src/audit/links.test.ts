import { describe, expect, it } from "vitest";
import { canonicalPageUrl, filterLinks, isCrawlable } from "./links.js";

const origin = "https://shop.example.com";
const page = "https://shop.example.com/products/";

describe("canonicalPageUrl", () => {
  it("drops the #hash and trailing slash", () => {
    expect(canonicalPageUrl(new URL("https://a.com/about/#team"))).toBe("https://a.com/about");
  });
  it("keeps the root slash and query string", () => {
    expect(canonicalPageUrl(new URL("https://a.com/?page=2"))).toBe("https://a.com/?page=2");
  });
});

describe("isCrawlable", () => {
  it("rejects other websites", () => {
    expect(isCrawlable(new URL("https://google.com/"), origin)).toBe(false);
  });
  it("rejects files and non-web links", () => {
    expect(isCrawlable(new URL("https://shop.example.com/brochure.pdf"), origin)).toBe(false);
    expect(isCrawlable(new URL("mailto:hi@example.com"), origin)).toBe(false);
  });
  it("rejects logout and delete links so a logged-in crawl stays safe", () => {
    expect(isCrawlable(new URL("https://shop.example.com/logout"), origin)).toBe(false);
    expect(isCrawlable(new URL("https://shop.example.com/account/sign-out"), origin)).toBe(false);
    expect(isCrawlable(new URL("https://shop.example.com/items/5?action=delete"), origin)).toBe(false);
  });
  it("accepts a normal page", () => {
    expect(isCrawlable(new URL("https://shop.example.com/cart"), origin)).toBe(true);
  });
});

describe("filterLinks", () => {
  it("resolves relative links, removes duplicates and keeps order", () => {
    const hrefs = ["/cart", "shoes", "#top", "/cart/", "https://twitter.com/shop", "/logout", "/cart#x", "javascript:void(0)"];
    expect(filterLinks(hrefs, page, origin)).toEqual([
      "https://shop.example.com/cart",
      "https://shop.example.com/products/shoes",
    ]);
  });
});
