import { afterEach, describe, expect, it, vi } from "vitest";
import { ensurePersistentStorage } from "@/freelib/storage/persist";

describe("ensurePersistentStorage", () => {
  const originalStorage = navigator.storage;

  afterEach(() => {
    Object.defineProperty(navigator, "storage", {
      value: originalStorage,
      configurable: true,
    });
  });

  it('returns "unsupported" when navigator.storage.persist is unavailable', async () => {
    Object.defineProperty(navigator, "storage", {
      value: undefined,
      configurable: true,
    });

    await expect(ensurePersistentStorage()).resolves.toBe("unsupported");
  });

  it('returns "persisted" without calling persist() when already persisted', async () => {
    const persisted = vi.fn().mockResolvedValue(true);
    const persist = vi.fn().mockResolvedValue(true);
    Object.defineProperty(navigator, "storage", {
      value: { persisted, persist },
      configurable: true,
    });

    await expect(ensurePersistentStorage()).resolves.toBe("persisted");
    expect(persisted).toHaveBeenCalledTimes(1);
    expect(persist).not.toHaveBeenCalled();
  });

  it('returns "granted" when persist() resolves true', async () => {
    const persisted = vi.fn().mockResolvedValue(false);
    const persist = vi.fn().mockResolvedValue(true);
    Object.defineProperty(navigator, "storage", {
      value: { persisted, persist },
      configurable: true,
    });

    await expect(ensurePersistentStorage()).resolves.toBe("granted");
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('returns "denied" when persist() resolves false', async () => {
    const persisted = vi.fn().mockResolvedValue(false);
    const persist = vi.fn().mockResolvedValue(false);
    Object.defineProperty(navigator, "storage", {
      value: { persisted, persist },
      configurable: true,
    });

    await expect(ensurePersistentStorage()).resolves.toBe("denied");
    expect(persist).toHaveBeenCalledTimes(1);
  });
});
