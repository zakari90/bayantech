import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ensurePersistentStorage } from "@/freelib/storage/persist";
import { PersistStorageGuard } from "@/freelib/storage/PersistStorageGuard";

let mockLocale = "en";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => mockLocale,
}));

function setNavigatorStorage(storageMock: unknown) {
  Object.defineProperty(globalThis.navigator, "storage", {
    value: storageMock,
    configurable: true,
    writable: true,
  });
}

describe("ensurePersistentStorage", () => {
  const originalStorageDescriptor = Object.getOwnPropertyDescriptor(
    globalThis.navigator,
    "storage",
  );

  afterEach(() => {
    if (originalStorageDescriptor) {
      Object.defineProperty(
        globalThis.navigator,
        "storage",
        originalStorageDescriptor,
      );
    } else {
      setNavigatorStorage(undefined);
    }
    vi.restoreAllMocks();
  });

  it("returns 'persisted' without calling persist() when already persisted", async () => {
    const persisted = vi.fn().mockResolvedValue(true);
    const persist = vi.fn().mockResolvedValue(true);
    setNavigatorStorage({ persisted, persist });

    const result = await ensurePersistentStorage();
    expect(result).toBe("persisted");
    expect(persisted).toHaveBeenCalledTimes(1);
    expect(persist).not.toHaveBeenCalled();
  });

  it("returns 'granted' when not yet persisted and persist() resolves true", async () => {
    const persisted = vi.fn().mockResolvedValue(false);
    const persist = vi.fn().mockResolvedValue(true);
    setNavigatorStorage({ persisted, persist });

    const result = await ensurePersistentStorage();
    expect(result).toBe("granted");
    expect(persisted).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it("returns 'denied' when not yet persisted and persist() resolves false", async () => {
    const persisted = vi.fn().mockResolvedValue(false);
    const persist = vi.fn().mockResolvedValue(false);
    setNavigatorStorage({ persisted, persist });

    const result = await ensurePersistentStorage();
    expect(result).toBe("denied");
    expect(persisted).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it("returns 'unsupported' when navigator.storage.persist is missing", async () => {
    setNavigatorStorage(undefined);
    expect(await ensurePersistentStorage()).toBe("unsupported");

    setNavigatorStorage({});
    expect(await ensurePersistentStorage()).toBe("unsupported");
  });

  it("returns 'unsupported' when navigator.storage throws", async () => {
    const persisted = vi.fn().mockRejectedValue(new Error("SecurityError"));
    const persist = vi.fn().mockResolvedValue(true);
    setNavigatorStorage({ persisted, persist });

    const result = await ensurePersistentStorage();
    expect(result).toBe("unsupported");
  });
});

describe("PersistStorageGuard", () => {
  const originalStorageDescriptor = Object.getOwnPropertyDescriptor(
    globalThis.navigator,
    "storage",
  );

  beforeEach(() => {
    mockLocale = "en";
    window.localStorage.clear();
  });

  afterEach(() => {
    if (originalStorageDescriptor) {
      Object.defineProperty(
        globalThis.navigator,
        "storage",
        originalStorageDescriptor,
      );
    } else {
      setNavigatorStorage(undefined);
    }
    vi.restoreAllMocks();
  });

  it("renders warning banner when denied, supports RTL for Arabic, and remembers dismissal for 7 days", async () => {
    mockLocale = "ar";
    const persisted = vi.fn().mockResolvedValue(false);
    const persist = vi.fn().mockResolvedValue(false);
    setNavigatorStorage({ persisted, persist });

    const { container } = render(React.createElement(PersistStorageGuard));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });

    expect(window.localStorage.getItem("storage_persist_status")).toBe("denied");
    expect(persist).toHaveBeenCalledTimes(1);
    expect(container.firstElementChild).toHaveAttribute("dir", "rtl");

    fireEvent.click(screen.getByRole("button", { name: "dismiss" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    const dismissedUntil = Number(
      window.localStorage.getItem("storage_persist_dismissed_until"),
    );
    expect(dismissedUntil).toBeGreaterThan(Date.now() + 6 * 24 * 60 * 60 * 1000);
  });

  it("renders nothing when storage is granted or persisted", async () => {
    setNavigatorStorage({
      persisted: vi.fn().mockResolvedValue(true),
      persist: vi.fn().mockResolvedValue(true),
    });

    render(React.createElement(PersistStorageGuard));

    await waitFor(() => {
      expect(window.localStorage.getItem("storage_persist_status")).toBe(
        "persisted",
      );
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
