import { beforeEach, describe, expect, it } from "vitest";
import { checkRateLimit, clearRateLimits, getClientIp } from "@/lib/rateLimit";

describe("rateLimit", () => {
  beforeEach(() => {
    clearRateLimits();
  });

  it("extracts client IP from proxy headers in priority order", () => {
    const req1 = new Request("https://bayyane.com/api/telemetry", {
      headers: {
        "x-nf-client-connection-ip": "1.2.3.4",
        "x-forwarded-for": "5.6.7.8, 9.10.11.12",
      },
    });
    expect(getClientIp(req1)).toBe("1.2.3.4");

    const req2 = new Request("https://bayyane.com/api/telemetry", {
      headers: { "x-forwarded-for": "5.6.7.8, 9.10.11.12" },
    });
    expect(getClientIp(req2)).toBe("5.6.7.8");
  });

  it("allows up to limit and blocks subsequent requests until window expires", () => {
    const t0 = 1_000_000;
    const opts = { limit: 2, windowMs: 60_000 };

    const r1 = checkRateLimit("test:ip", opts, t0);
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);

    const r2 = checkRateLimit("test:ip", opts, t0 + 1000);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);

    const r3 = checkRateLimit("test:ip", opts, t0 + 2000);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBe(58);

    // After window expires
    const r4 = checkRateLimit("test:ip", opts, t0 + 60_001);
    expect(r4.allowed).toBe(true);
    expect(r4.remaining).toBe(1);
  });
});
