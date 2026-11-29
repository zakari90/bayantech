import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockCreate, mockCount, mockFindMany } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockCount: vi.fn(),
  mockFindMany: vi.fn(),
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

import { trackTelemetry } from "@/lib/telemetry";
import { GET, POST } from "@/app/api/telemetry/route";

describe("telemetry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("trackTelemetry sends once per onceKey and never throws offline", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Offline"));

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

  it("GET /api/telemetry aggregates counts by service and event", async () => {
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
