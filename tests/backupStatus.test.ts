import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  getBackupState,
  getLastBackupAt,
  markBackupDone,
  markFirstSeenIfNeeded,
  OVERDUE_DAYS,
} from "@/freelib/backup/backupStatus";
import { useBackupReminder } from "@/freelib/backup/useBackupReminder";

function createMockLocalStorage(): Storage {
  let store: Record<string, string> = {};
  return {
    get length() {
      return Object.keys(store).length;
    },
    clear() {
      store = {};
    },
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    key(index: number) {
      return Object.keys(store)[index] ?? null;
    },
    removeItem(key: string) {
      delete store[key];
    },
    setItem(key: string, value: string) {
      store[key] = String(value);
    },
  };
}

describe("backupStatus & useBackupReminder", () => {
  const baseNow = new Date("2026-06-15T12:00:00.000Z").getTime();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(baseNow);
    const mockStorage = createMockLocalStorage();
    vi.stubGlobal("localStorage", mockStorage);
    Object.defineProperty(window, "localStorage", {
      value: mockStorage,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns 'ok' when last backup was 3 days ago", () => {
    const threeDaysMs = 3 * 86_400_000;
    localStorage.setItem("autosave_last_run", String(baseNow - threeDaysMs));

    const result = getBackupState(baseNow);
    expect(result.state).toBe("ok");
    expect(result.daysSince).toBe(3);
    expect(result.lastAt).toBe(baseNow - threeDaysMs);
  });

  it("returns 'overdue' when last backup was 7 days ago", () => {
    const sevenDaysMs = OVERDUE_DAYS * 86_400_000;
    localStorage.setItem("autosave_last_run", String(baseNow - sevenDaysMs));

    const result = getBackupState(baseNow);
    expect(result.state).toBe("overdue");
    expect(result.daysSince).toBe(7);
    expect(result.lastAt).toBe(baseNow - sevenDaysMs);
  });

  it("returns 'never' with no record after 2 days", () => {
    const twoDaysMs = 2 * 86_400_000;
    localStorage.setItem("backup_first_seen", String(baseNow - twoDaysMs));

    const result = getBackupState(baseNow);
    expect(result.state).toBe("never");
    expect(result.lastAt).toBeNull();
    expect(result.daysSince).toBeNull();
  });

  it("returns 'ok' with no record after 1 hour", () => {
    const oneHourMs = 60 * 60 * 1000;
    localStorage.setItem("backup_first_seen", String(baseNow - oneHourMs));

    const result = getBackupState(baseNow);
    expect(result.state).toBe("ok");
    expect(result.lastAt).toBeNull();
    expect(result.daysSince).toBeNull();
  });

  it("markBackupDone updates autosave_last_run in localStorage", () => {
    expect(getLastBackupAt()).toBeNull();
    markBackupDone();
    expect(localStorage.getItem("autosave_last_run")).toBe(String(baseNow));
    expect(getLastBackupAt()).toBe(baseNow);
  });

  it("useBackupReminder.backupNow does NOT call markBackupDone when runExport throws", async () => {
    localStorage.setItem("backup_first_seen", String(baseNow - 2 * 86_400_000));
    const failingExport = vi.fn().mockRejectedValue(new Error("Download blocked"));

    const { result } = renderHook(() => useBackupReminder(failingExport));

    expect(result.current.state).toBe("never");

    await expect(
      act(async () => {
        await result.current.backupNow();
      }),
    ).rejects.toThrow("Download blocked");

    expect(failingExport).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("autosave_last_run")).toBeNull();
    expect(result.current.state).toBe("never");
  });

  it("useBackupReminder.backupNow updates state to 'ok' when runExport succeeds", async () => {
    localStorage.setItem("backup_first_seen", String(baseNow - 2 * 86_400_000));
    markFirstSeenIfNeeded();
    const okExport = vi.fn().mockResolvedValue(undefined);

    const { result } = renderHook(() => useBackupReminder(okExport));
    expect(result.current.state).toBe("never");

    await act(async () => {
      await result.current.backupNow();
    });

    expect(okExport).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("autosave_last_run")).toBe(String(baseNow));
    expect(result.current.state).toBe("ok");
  });
});
