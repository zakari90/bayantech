/* eslint-disable @typescript-eslint/no-explicit-any */
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeLocalDb, DB_NAME, getDb } from "@/freelib/dexie/dbSchema";
import { folderSettingsDb } from "@/freelib/backup/folderBackup";
import * as backupFormat from "@/freelib/backup/backupFormat";
import {
  performFreeDatabaseExport,
  performScheduleDatabaseExport,
} from "@/utils/backupUtils";

function createMockFileHandle(name: string) {
  let content = "";
  const permission: "granted" | "prompt" | "denied" = "granted";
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
    writeSpy,
    closeSpy,
    createWritableSpy,
    queryPermission: vi.fn(async () => permission),
    requestPermission: vi.fn(async () => "granted"),
    createWritable: createWritableSpy,
  };
}

describe("center-name-year backup export & overwrite", () => {
  const fixedYear = new Date().getFullYear();

  beforeEach(async () => {
    closeLocalDb();
    await Dexie.delete(DB_NAME);
    await folderSettingsDb.table("kv").clear();
  });

  afterEach(() => {
    delete (window as any).showSaveFilePicker;
    vi.restoreAllMocks();
  });

  it("falls back to <center-name>-<year>.json download when showSaveFilePicker is unavailable", async () => {
    delete (window as any).showSaveFilePicker;
    const db = getDb();
    await db.centers.put({
      id: "center-1",
      adminId: "admin-1",
      name: "Al Amal Center",
      classrooms: [],
      workingDays: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    const downloadSpy = vi
      .spyOn(backupFormat, "triggerJsonDownload")
      .mockImplementation(() => 0);

    const exportedFree = await performFreeDatabaseExport();
    expect(exportedFree).toBe(true);
    expect(downloadSpy).toHaveBeenCalledWith(
      expect.objectContaining({ app: "center-free" }),
      `al-amal-center-${fixedYear}.json`,
    );

    const exportedSched = await performScheduleDatabaseExport();
    expect(exportedSched).toBe(true);
    expect(downloadSpy).toHaveBeenCalledWith(
      expect.objectContaining({ app: "center-schedule" }),
      `al-amal-center-schedule-${fixedYear}.json`,
    );
  });

  it("uses showSaveFilePicker on first click and overwrites the stored file handle on subsequent clicks", async () => {
    const db = getDb();
    await db.centers.put({
      id: "center-1",
      adminId: "admin-1",
      name: "Bayantech Academy",
      classrooms: [],
      workingDays: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    // Store handles in an in-memory KV map because fake-indexeddb cannot structured-clone mock functions
    const kvStore = new Map<string, any>();
    vi.spyOn(folderSettingsDb, "table").mockReturnValue({
      get: vi.fn(async (key: string) => kvStore.get(key)),
      put: vi.fn(async (row: any) => {
        kvStore.set(row.key, row);
        return row.key;
      }),
    } as any);

    const expectedFilename = `bayantech-academy-${fixedYear}.json`;
    const mockHandle = createMockFileHandle(expectedFilename);
    const pickerSpy = vi.fn(async () => mockHandle);
    (window as any).showSaveFilePicker = pickerSpy;
    const downloadSpy = vi
      .spyOn(backupFormat, "triggerJsonDownload")
      .mockImplementation(() => 0);

    // First export opens save picker with center-name-year.json suggestion
    const first = await performFreeDatabaseExport();
    expect(first).toBe(true);
    expect(pickerSpy).toHaveBeenCalledTimes(1);
    expect(pickerSpy).toHaveBeenCalledWith(
      expect.objectContaining({ suggestedName: expectedFilename }),
    );
    expect(mockHandle.createWritableSpy).toHaveBeenCalledTimes(1);

    // Add a student, then export again: overwrites stored handle directly without re-opening picker
    await db.students.put({
      id: "stu-1",
      name: "Salma",
      email: "salma@example.com",
      phone: "0600000000",
      grade: "10",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    const second = await performFreeDatabaseExport();
    expect(second).toBe(true);
    expect(pickerSpy).toHaveBeenCalledTimes(1);
    expect(mockHandle.createWritableSpy).toHaveBeenCalledTimes(2);
    expect(JSON.parse(mockHandle.getContent()).tables.students).toHaveLength(1);
    expect(downloadSpy).not.toHaveBeenCalled();
  });

  it("returns false cleanly when user cancels showSaveFilePicker", async () => {
    const abortErr = Object.assign(new Error("User aborted"), {
      name: "AbortError",
    });
    (window as any).showSaveFilePicker = vi.fn().mockRejectedValue(abortErr);
    const downloadSpy = vi
      .spyOn(backupFormat, "triggerJsonDownload")
      .mockImplementation(() => 0);

    const exported = await performFreeDatabaseExport();
    expect(exported).toBe(false);
    expect(downloadSpy).not.toHaveBeenCalled();
  });
});
