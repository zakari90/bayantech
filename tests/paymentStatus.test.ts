import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkPaymentStatus, getPaymentPeriod } from "@/freelib/payment-utils";
import {
  getLocalTodayISO,
  parseLocalDateToTimestamp,
} from "@/freelib/utils/localDate";

describe("payment status period logic", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts late payments made after the period end day in the same month", () => {
    // Center period is 1st-10th, today is the 20th.
    vi.setSystemTime(new Date(2026, 11, 20, 12, 0, 0));
    const receipts = [
      { amount: 500, date: new Date(2026, 11, 15, 12).getTime() },
    ];

    const status = checkPaymentStatus(receipts, 1, 10, 500);

    expect(status.status).toBe("PAID");
    expect(status.amountPaid).toBe(500);
  });

  it("ignores receipts from other months in a same-month period", () => {
    vi.setSystemTime(new Date(2026, 11, 20, 12, 0, 0));
    const receipts = [
      { amount: 500, date: new Date(2026, 10, 15, 12).getTime() },
    ];

    const status = checkPaymentStatus(receipts, 1, 10, 500);

    expect(status.status).toBe("UNPAID");
    expect(status.amountPaid).toBe(0);
  });

  it("returns PARTIAL when amount paid is below the target", () => {
    vi.setSystemTime(new Date(2026, 11, 20, 12, 0, 0));
    const receipts = [
      { amount: 200, date: new Date(2026, 11, 5, 12).getTime() },
    ];

    const status = checkPaymentStatus(receipts, 1, 10, 500);

    expect(status.status).toBe("PARTIAL");
    expect(status.isPaid).toBe(false);
  });

  it("keeps cross-month periods scoped to their date range", () => {
    // Period 25th -> 24th. On Jan 15 we are in Dec 25 - Jan 24.
    vi.setSystemTime(new Date(2027, 0, 15, 12, 0, 0));
    const period = getPaymentPeriod(25, 24);
    expect(period.start.getMonth()).toBe(11);
    expect(period.start.getDate()).toBe(25);
    expect(period.end.getMonth()).toBe(0);
    expect(period.end.getDate()).toBe(24);

    const inside = checkPaymentStatus(
      [{ amount: 300, date: new Date(2027, 0, 10, 12).getTime() }],
      25,
      24,
      300,
    );
    expect(inside.status).toBe("PAID");

    const outside = checkPaymentStatus(
      [{ amount: 300, date: new Date(2026, 11, 20, 12).getTime() }],
      25,
      24,
      300,
    );
    expect(outside.status).toBe("UNPAID");
  });

  it("ignores voided and deleted receipts", () => {
    vi.setSystemTime(new Date(2026, 11, 20, 12, 0, 0));
    const now = new Date(2026, 11, 5, 12).getTime();
    const status = checkPaymentStatus(
      [
        { amount: 500, date: now, voidedAt: Date.now() },
        { amount: 500, date: now, deletedAt: Date.now() },
      ],
      1,
      10,
      500,
    );

    expect(status.status).toBe("UNPAID");
    expect(status.amountPaid).toBe(0);
  });
});

describe("local date helpers", () => {
  it("formats today in local time and parses dates at local noon", () => {
    const date = new Date(2026, 11, 20, 23, 30, 0);
    expect(getLocalTodayISO(date)).toBe("2026-12-20");

    const timestamp = parseLocalDateToTimestamp("2026-12-20");
    const parsed = new Date(timestamp);
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(11);
    expect(parsed.getDate()).toBe(20);
    expect(parsed.getHours()).toBe(12);
  });

  it("falls back when the date string is invalid", () => {
    expect(parseLocalDateToTimestamp("not-a-date", 12345)).toBe(12345);
  });
});
