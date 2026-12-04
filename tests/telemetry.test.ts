import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockCreate, mockCount, mockFindMany, mockGetSession } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockCount: vi.fn(),
  mockFindMany: vi.fn(),
  mockGetSession: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  default: {
    freeVersionTelemetry: {
      create: mockCreate,
      count: mockCount,
      findMany: mockFindMany,
    },
  },
}));

vi.mock("@/lib/server-auth", () => ({
  getSession: mockGetSession,
}));

import { trackTelemetry } from "@/lib/telemetry";
import { GET, POST } from "@/app/api/telemetry/route";

describe("telemetry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("trackTelemetry requires opt-in consent, sends once per onceKey, and never throws offline", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Offline"));

    // Should NOT send when consent is unset or declined
    trackTelemetry("WATER_MANAGER_FIRST_USE", "water_once_key");
    window.localStorage.setItem("bayyane_tracking_consent", "declined");
    trackTelemetry("WATER_MANAGER_FIRST_USE", "water_once_key");
    expect(fetchSpy).not.toHaveBeenCalled();

    // Sends once when consent is accepted
    window.localStorage.setItem("bayyane_tracking_consent", "accepted");
    trackTelemetry("WATER_MANAGER_FIRST_USE", "water_once_key");
    trackTelemetry("WATER_MANAGER_FIRST_USE", "water_once_key");

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "WATER_MANAGER_FIRST_USE" }),
    });

    fetchSpy.mockRestore();
  });

  it("POST /api/telemetry rejects unknown events with 400", async () => {
    const req = new Request("https://bayyane.com/api/telemetry", {
      method: "POST",
      body: JSON.stringify({ event: "UNKNOWN_JUNK" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("POST /api/telemetry records valid events with country header", async () => {
    mockCreate.mockResolvedValue({ id: "t1" });
    const req = new Request("https://bayyane.com/api/telemetry", {
      method: "POST",
      headers: { "x-country": "MA" },
      body: JSON.stringify({ event: "SCHEDULE_TAB_USED" }),
    });

    const res = await POST(req);
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json).toEqual({ success: true, id: "t1" });
    expect(mockCreate).toHaveBeenCalledWith({
      data: { event: "SCHEDULE_TAB_USED", country: "MA" },
    });
  });

  it("GET /api/telemetry rejects unauthenticated requests with 401", async () => {
    mockGetSession.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("GET /api/telemetry aggregates counts by service and event for ADMIN", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "a1", role: "ADMIN" } });
    mockCount.mockResolvedValue(2);
    mockFindMany.mockResolvedValue([{ id: "1", event: "SCHEDULE_TAB_USED" }]);

    const res = await GET();
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.byService).toEqual({
      centerManagement: 2,
      scheduleTools: 8,
      waterAssociation: 6,
    });
    expect(json.recent).toHaveLength(1);
  });
});
