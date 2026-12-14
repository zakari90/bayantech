/* eslint-disable @typescript-eslint/no-explicit-any */
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeLocalDb, DB_NAME, getDb } from "@/freelib/dexie/dbSchema";
import {
  chooseAutoSaveFile,
  getAutoSaveFileState,
  syncAutoSaveFile,
} from "@/freelib/backup/autoSaveFile";
import * as backupFormat from "@/freelib/backup/backupFormat";
import * as backupStatus from "@/freelib/backup/backupStatus";
import { folderSettingsDb } from "@/freelib/backup/folderBackup";
import {
  getFolderBackupSnapshot,
  requestFolderBackup,
  resetSchedulerStateForTest,
} from "@/freelib/backup/folderBackupScheduler";

function createMockHandle(
  name: string,
  initialPermission: "granted" | "prompt" | "denied" = "granted",
) {
  let content = "";
  let permission = initialPermission;
  const writeSpy = vi.fn(async (text: string) => {
    content = text;
  });
  const closeSpy = vi.fn(async () => {});
  const createWritableSpy = vi.fn(async () => ({
    write: writeSpy,
    close: closeSpy,
  }));

  return {
    name,
    kind: "file" as const,
    getContent: () => content,
    setPermission: (p: "granted" | "prompt" | "denied") => {
      permission = p;
    },
    createWritableSpy,
    queryPermission: vi.fn(async () => permission),
    requestPermission: vi.fn(async () => "granted"),
    createWritable: createWritableSpy,
  };
}

describe("safer auto-save file sync", () => {
  const fixedYear = new Date().getFullYear();

  beforeEach(async () => {
    resetSchedulerStateForTest();
    closeLocalDb();
    await Dexie.delete(DB_NAME);
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (window as any).showSaveFilePicker;
    vi.restoreAllMocks();
  });

  it("writes to autoSaveFile_center-free on debounced saves without touching manual exportFile_center-free", async () => {
    const db = getDb();
    await db.centers.put({
      id: "center-1",
      adminId: "admin-1",
      name: "Noor Center",
      classrooms: [],
      workingDays: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    const autoHandle = createMockHandle(`noor-center-autosave-${fixedYear}.json`);
    const manualHandle = createMockHandle(`noor-center-${fixedYear}.json`);

    const kvStore = new Map<string, any>([
      ["exportFile_center-free", { key: "exportFile_center-free", handle: manualHandle }],
    ]);
    vi.spyOn(folderSettingsDb, "table").mockReturnValue({
      get: vi.fn(async (key: string) => kvStore.get(key)),
      put: vi.fn(async (row: any) => {
        kvStore.set(row.key, row);
        return row.key;
      }),
      delete: vi.fn(async (key: string) => {
        kvStore.delete(key);
      }),
    } as any);

    const pickerSpy = vi.fn(async () => autoHandle);
    (window as any).showSaveFilePicker = pickerSpy;
    const markSpy = vi.spyOn(backupStatus, "markBackupDone").mockImplementation(() => {});

    const chosenName = await chooseAutoSaveFile("center-free");
    expect(chosenName).toBe(`noor-center-autosave-${fixedYear}.json`);
    expect(pickerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        suggestedName: `noor-center-autosave-${fixedYear}.json`,
      }),
    );

    // Simulate a real Dexie save (subject insert) and verify the Dexie hook itself triggers the debounced save
    localStorage.setItem("folder_backup_delay_ms", "20");
    await db.subjects.put({
      id: "sub-auto-1",
      centerId: "center-1",
      name: "Math",
      grade: "11",
      price: 200,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    await vi.waitFor(
      () => {
        expect(autoHandle.createWritableSpy).toHaveBeenCalledTimes(1);
      },
      { timeout: 2000 },
    );
    localStorage.removeItem("folder_backup_delay_ms");
    expect(JSON.parse(autoHandle.getContent()).tables.subjects).toHaveLength(1);
    expect(manualHandle.createWritableSpy).not.toHaveBeenCalled();
    expect(markSpy).toHaveBeenCalledWith("auto-file");
    expect(getFolderBackupSnapshot()).toEqual(
      expect.objectContaining({
        ok: true,
        targetName: `noor-center-autosave-${fixedYear}.json`,
      }),
    );
  });

  it("skips silently without downloading when permission is needs-permission", async () => {
    const autoHandle = createMockHandle("center-autosave-2026.json", "prompt");
    const kvStore = new Map<string, any>([
      ["autoSaveFile_center-free", { key: "autoSaveFile_center-free", handle: autoHandle }],
    ]);
    vi.spyOn(folderSettingsDb, "table").mockReturnValue({
      get: vi.fn(async (key: string) => kvStore.get(key)),
    } as any);
    (window as any).showSaveFilePicker = vi.fn();
    const downloadSpy = vi
      .spyOn(backupFormat, "triggerJsonDownload")
      .mockImplementation(() => 0);

    const state = await getAutoSaveFileState("center-free");
    expect(state).toEqual({
      state: "needs-permission",
      name: "center-autosave-2026.json",
    });

    const res = await syncAutoSaveFile("center-free");
    expect(res.written).toBe(false);
    expect(res.state).toBe("needs-permission");
    expect(autoHandle.createWritableSpy).not.toHaveBeenCalled();
    expect(downloadSpy).not.toHaveBeenCalled();
  });
});
