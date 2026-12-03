import { describe, expect, it } from "vitest";
import { RateLimiter, waitMessage } from "./rateLimit.js";

describe("RateLimiter", () => {
  it("allows up to the limit, then asks to wait", () => {
    const limiter = new RateLimiter(2, 60_000);
    expect(limiter.take("ip1", 0)).toBe(0);
    expect(limiter.take("ip1", 1_000)).toBe(0);
    expect(limiter.take("ip1", 2_000)).toBe(58); // first hit expires at 60s
  });

  it("counts each visitor separately", () => {
    const limiter = new RateLimiter(1, 60_000);
    expect(limiter.take("ip1", 0)).toBe(0);
    expect(limiter.take("ip2", 0)).toBe(0);
  });

  it("allows again after the window passes", () => {
    const limiter = new RateLimiter(1, 60_000);
    limiter.take("ip1", 0);
    expect(limiter.take("ip1", 60_001)).toBe(0);
  });

  it("formats the wait time", () => {
    expect(waitMessage(30)).toBe("30 seconds");
    expect(waitMessage(600)).toBe("10 minutes");
    expect(waitMessage(36_000)).toBe("10 hours");
  });
});
