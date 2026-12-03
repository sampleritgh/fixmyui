import { describe, expect, it } from "vitest";
import { isPrivateIp, normalizeUrl } from "./urlGuard.js";

describe("normalizeUrl", () => {
  it("adds https:// when missing", () => {
    expect(normalizeUrl("example.com").toString()).toBe("https://example.com/");
  });

  it("rejects localhost", () => {
    expect(() => normalizeUrl("http://localhost:3000")).toThrow();
  });

  it("rejects non-http protocols", () => {
    expect(() => normalizeUrl("ftp://example.com")).toThrow();
  });
});

describe("isPrivateIp", () => {
  it.each(["127.0.0.1", "10.1.2.3", "192.168.1.10", "172.20.0.5", "169.254.169.254", "::1", "fd00::1"])(
    "blocks %s",
    (ip) => expect(isPrivateIp(ip)).toBe(true),
  );

  it.each(["8.8.8.8", "142.250.190.78", "2606:4700:4700::1111"])("allows %s", (ip) => {
    expect(isPrivateIp(ip)).toBe(false);
  });
});
