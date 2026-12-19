/* eslint-disable @typescript-eslint/no-explicit-any */
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeLocalDb, DB_NAME, getDb } from "@/freelib/dexie/dbSchema";
import {
  chooseBackupFolder,
  FOLDER_HANDLE_KEY,
  folderSettingsDb,
  getFolderState,
  prune,
  resetFolderVersionTimer,
  writeFolderBackup,
  writeVerified,
} from "@/freelib/backup/folderBackup";
import * as backupStatus from "@/freelib/backup/backupStatus";
import {
  FOLDER_DELAY_KEY,
  FOLDER_LAST_SUCCESS_KEY,
  getFolderBackupSnapshot,
  LAST_CHANGE_AT_KEY,
  requestFolderBackup,
  resetSchedulerStateForTest,
  runStartupCatchUp,
} from "@/freelib/backup/folderBackupScheduler";
import { runDiag } from "@/freelib/diag";

function createMockDirectoryHandle(
  name = "BackupUSB",
  options?: {
    permission?: "granted" | "prompt" | "denied";
    sizeMismatch?: boolean;
    failWrite?: Error | null;
    initialFiles?: Record<string, { text: string; lastModified: number }>;
    writeDelayMs?: number;
  },
) {
  const files = new Map<string, { text: string; lastModified: number }>(
    Object.entries(options?.initialFiles ?? {}),
  );
  let permission = options?.permission ?? "granted";
  const writtenNames: string[] = [];

  const dirHandle = {
    name,
    kind: "directory",
    setPermission(next: "granted" | "prompt" | "denied") {
      permission = next;
    },
    getWrittenNames: () => [...writtenNames],
    async queryPermission() {
      return permission;
    },
    async requestPermission() {
      permission = "granted";
      return "granted";
    },
    async getFileHandle(fileName: string) {
      return {
        name: fileName,
        async createWritable() {
          let pending = "";
          return {
            async write(text: string) {
              if (options?.failWrite) throw options.failWrite;
              if (options?.writeDelayMs) {
                await new Promise((r) => setTimeout(r, options.writeDelayMs));
              }
              pending = text;
            },
            async close() {
              files.set(fileName, { text: pending, lastModified: Date.now() });
              writtenNames.push(fileName);
            },
          };
        },
        async getFile() {
          const entry = files.get(fileName) ?? { text: "", lastModified: Date.now() };
          const realSize = new TextEncoder().encode(entry.text).length;
          return {
            size: options?.sizeMismatch ? realSize + 10 : realSize,
            lastModified: entry.lastModified,
          };
        },
      };
    },
    async removeEntry(fileName: string) {
      files.delete(fileName);
    },
    async *values() {
      for (const [fileName] of files.entries()) {
        yield {
          kind: "file",
          name: fileName,
          async getFile() {
            const entry = files.get(fileName)!;
            return {
              size: new TextEncoder().encode(entry.text).length,
              lastModified: entry.lastModified,
            };
          },
        };
      }
    },
    _files: files,
  };

  return dirHandle;
}

describe("folderBackup & folderBackupScheduler", () => {
  const kvStore = new Map<string, any>();

  beforeEach(async () => {
    vi.useRealTimers();
    resetSchedulerStateForTest();
    resetFolderVersionTimer();
    localStorage.clear();
    kvStore.clear();

    vi.spyOn(folderSettingsDb, "table").mockImplementation(
      () =>
        ({
          async put(item: { key: string; handle: any }) {
            kvStore.set(item.key, item);
            return item.key;
          },
          async get(key: string) {
            return kvStore.get(key);
          },
          async delete(key: string) {
            kvStore.delete(key);
          },
        }) as any,
    );

    closeLocalDb();
    await Dexie.delete(DB_NAME);
    await getDb().open();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (typeof window !== "undefined" && "showDirectoryPicker" in window) {
      delete (window as any).showDirectoryPicker;
    }
  });

  it("debounces 10 rapid calls into exactly 1 backup write", async () => {
    const dir = createMockDirectoryHandle("USBDrive");
    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue(dir);
    await chooseBackupFolder();

    localStorage.setItem(FOLDER_DELAY_KEY, "5000");
    const markSpy = vi.spyOn(backupStatus, "markBackupDone");

    for (let i = 0; i < 10; i++) {
      void requestFolderBackup("debounce");
    }

    await vi.advanceTimersByTimeAsync(4999);
    expect(markSpy).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(10);
    expect(markSpy).toHaveBeenCalledTimes(1);
    expect(markSpy).toHaveBeenCalledWith("folder");
    expect(dir._files.has("center-backup-latest.json")).toBe(true);
  });

  it("single-flight triggers exactly one follow-up write if changed during a write", async () => {
    let writeCount = 0;
    const dir = createMockDirectoryHandle("USBDrive", { writeDelayMs: 50 });
    const origGetFileHandle = dir.getFileHandle.bind(dir);
    dir.getFileHandle = async (name: string) => {
      if (name === "center-backup-latest.json") writeCount++;
      return origGetFileHandle(name);
    };

    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue(dir);
    await chooseBackupFolder();

    // Start first manual write
    const firstWrite = requestFolderBackup("manual");
    // While write #1 is running, fire multiple follow-up changes
    await vi.advanceTimersByTimeAsync(10);
    void requestFolderBackup("manual");
    void requestFolderBackup("manual");
    void requestFolderBackup("manual");

    await vi.advanceTimersByTimeAsync(200);
    await firstWrite;

    expect(writeCount).toBe(2);
  });

  it("prune keeps only the newest N files sorted lexicographically", async () => {
    const initial: Record<string, { text: string; lastModified: number }> = {};
    for (let i = 1; i <= 33; i++) {
      const day = String(i).padStart(2, "0");
      initial[`center-backup-daily-2026-01-${day}.json`] = {
        text: "{}",
        lastModified: i * 1000,
      };
    }
    const dir = createMockDirectoryHandle("USBDrive", { initialFiles: initial });

    await prune(dir, "center-backup-daily-", 30);

    expect(dir._files.size).toBe(30);
    expect(dir._files.has("center-backup-daily-2026-01-01.json")).toBe(false);
    expect(dir._files.has("center-backup-daily-2026-01-03.json")).toBe(false);
    expect(dir._files.has("center-backup-daily-2026-01-04.json")).toBe(true);
    expect(dir._files.has("center-backup-daily-2026-01-33.json")).toBe(true);
  });

  it("maps PERMISSION vs WRITE_FAILED accurately and never calls markBackupDone on failure", async () => {
    const markSpy = vi.spyOn(backupStatus, "markBackupDone");

    // 1. PERMISSION error (ungranted permission)
    const dirPerm = createMockDirectoryHandle("USB", { permission: "prompt" });
    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue(dirPerm);
    await chooseBackupFolder();

    await requestFolderBackup("manual");
    expect(getFolderBackupSnapshot().ok).toBe(false);
    expect(getFolderBackupSnapshot().reason).toBe("PERMISSION");
    expect(markSpy).not.toHaveBeenCalled();

    // 2. WRITE_FAILED error (disk / USB disconnected during write)
    const dirFail = createMockDirectoryHandle("USB", {
      permission: "granted",
      failWrite: new Error("Disk disconnected"),
    });
    await folderSettingsDb.table("kv").put({
      key: FOLDER_HANDLE_KEY,
      handle: dirFail,
    });

    await requestFolderBackup("manual");
    expect(getFolderBackupSnapshot().ok).toBe(false);
    expect(getFolderBackupSnapshot().reason).toBe("WRITE_FAILED");
    expect(markSpy).not.toHaveBeenCalled();

    // Retry fires once after 60s
    await vi.advanceTimersByTimeAsync(60_000);
    expect(markSpy).not.toHaveBeenCalled();
  });

  it("writeVerified throws on size mismatch", async () => {
    const dir = createMockDirectoryHandle("BadUSB", { sizeMismatch: true });
    await expect(
      writeVerified(dir, "center-backup-latest.json", '{"hello":1}'),
    ).rejects.toThrow("size mismatch");
  });

  it("startup catch-up runs when last_change_at is newer than last backup, and skips otherwise", async () => {
    const dir = createMockDirectoryHandle("USB");
    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue(dir);
    await chooseBackupFolder();

    // Up to date -> skip
    localStorage.setItem(LAST_CHANGE_AT_KEY, "1000");
    localStorage.setItem(FOLDER_LAST_SUCCESS_KEY, "2000");
    expect(await runStartupCatchUp()).toBe(false);

    // Stale -> run immediately
    localStorage.setItem(LAST_CHANGE_AT_KEY, "5000");
    localStorage.setItem(FOLDER_LAST_SUCCESS_KEY, "2000");
    expect(await runStartupCatchUp()).toBe(true);
    expect(dir._files.has("center-backup-latest.json")).toBe(true);

    const stateRes = await getFolderState();
    expect(stateRes.state).toBe("ready");

    const diag = (await runDiag("folder")) as {
      state: string;
      files: Array<{ name: string }>;
    };
    expect(diag.state).toBe("ready");
    expect(diag.files.some((f) => f.name === "center-backup-latest.json")).toBe(true);
  });

  it("uses distinct filenames for center and schedule backups in the same folder", async () => {
    const dir = createMockDirectoryHandle("USB");
    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue(dir);
    await chooseBackupFolder();

    await writeFolderBackup({ app: "center-free", tables: {} }, "center-free");
    await writeFolderBackup({ app: "center-schedule", tables: {} }, "center-schedule");

    expect(dir._files.has("center-backup-latest.json")).toBe(true);
    expect(dir._files.has("center-schedule-backup-latest.json")).toBe(true);
    const scheduleLatest = dir._files.get("center-schedule-backup-latest.json");
    expect(scheduleLatest && JSON.parse(scheduleLatest.text).app).toBe("center-schedule");
  });

  it("writeFolderBackup rejects directly when permission is not granted", async () => {
    const dir = createMockDirectoryHandle("USB", { permission: "denied" });
    (window as any).showDirectoryPicker = vi.fn().mockResolvedValue(dir);
    await chooseBackupFolder();

    await expect(writeFolderBackup({ test: true })).rejects.toThrow("PERMISSION");
  });
});
