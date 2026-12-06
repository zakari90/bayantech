import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeLocalDb,
  DB_NAME,
  getDb,
  ReceiptType,
  Role,
} from "@/freelib/dexie/dbSchema";
import {
  closeScheduleDb,
  getScheduleDb,
  SCHEDULE_DB_NAME,
} from "@/freelib/dexie/scheduleDb";
import {
  receiptActions,
  studentActions,
  userActions,
} from "@/freelib/dexie/freedexieaction";
import { softDelete, voidPayment } from "@/freelib/dexie/softDelete";
import {
  buildBackup,
  SUPPORTED_SCHEMA_VERSION,
} from "@/freelib/backup/backupFormat";
import {
  analyzeBackup,
  closeSnapshotsDb,
  executeImportBackup,
  listSafetySnapshots,
  MAX_SNAPSHOTS,
  SNAPSHOT_DB_NAME,
  undoLastImport,
} from "@/freelib/backup/importBackup";
import { runDiag } from "@/freelib/diag";

describe("backupFormat & importBackup", () => {
  beforeEach(async () => {
    closeLocalDb();
    closeScheduleDb();
    closeSnapshotsDb();
    await Dexie.delete(DB_NAME);
    await Dexie.delete(SCHEDULE_DB_NAME);
    await Dexie.delete(SNAPSHOT_DB_NAME);

    await getDb().open();
    await getScheduleDb().open();

    // Stub Blob URL APIs used for safety-copy browser download
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:mock-safety-copy"),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("round-trip export -> clear -> replace import restores identical data including deleted/voided/changeLog and excludes users/passwords", async () => {
    const now = Date.now();
    await userActions.create({
      id: "usr-admin",
      email: "admin@center.local",
      password: "secret-password-hash",
      name: "Admin",
      role: Role.ADMIN,
      createdAt: now,
      updatedAt: now,
    });
    await studentActions.create({
      id: "stu-1",
      name: "Nadia",
      createdAt: now,
      updatedAt: now,
    });
    await studentActions.create({
      id: "stu-deleted",
      name: "Soft Deleted Student",
      createdAt: now,
      updatedAt: now,
    });
    await softDelete("students", "stu-deleted", "Moved");

    await receiptActions.create({
      id: "rec-voided",
      receiptNumber: "RCP-V1",
      amount: 300,
      type: ReceiptType.STUDENT_PAYMENT,
      date: now,
      studentId: "stu-1",
      createdAt: now,
      updatedAt: now,
    });
    await voidPayment("rec-voided", "Duplicate payment");

    const backup = await buildBackup("center-free");
    expect(backup.app).toBe("center-free");
    expect(backup.schemaVersion).toBe(SUPPORTED_SCHEMA_VERSION);
    expect(typeof backup.exportedAt).toBe("string");
    expect((backup.tables as Record<string, unknown>).users).toBeUndefined();
    expect(backup.tables.students).toHaveLength(2);
    expect(backup.tables.receipts).toHaveLength(1);
    expect(backup.tables.changeLog.length).toBeGreaterThan(0);

    const json = JSON.stringify(backup);
    expect(json).not.toContain("secret-password-hash");

    // Clear all center data tables
    const db = getDb();
    await Promise.all([
      db.students.clear(),
      db.receipts.clear(),
      db.changeLog.clear(),
    ]);

    const analysis = await analyzeBackup(json, "center-free");
    expect(analysis.valid).toBe(true);
    expect(analysis.detectedFormat).toBe("v1");

    const result = await executeImportBackup(analysis, "replace");
    expect(result.totals.added).toBeGreaterThan(0);

    const restoredStudents = await db.students.toArray();
    const restoredReceipts = await db.receipts.toArray();
    const restoredLogs = await db.changeLog.toArray();
    expect(restoredStudents).toEqual(backup.tables.students);
    expect(restoredReceipts).toEqual(backup.tables.receipts);
    expect(restoredLogs).toEqual(backup.tables.changeLog);
  });

  it("converts legacy schemaVersion 0 format and rejects wrong app, higher version, and truncated JSON", async () => {
    const now = Date.now();
    // 1. Legacy v0 raw tables object
    const legacyRaw = JSON.stringify({
      students: [
        { id: "old-s1", name: "Old Student", createdAt: now, updatedAt: now },
      ],
    });
    const legacyAnalysis = await analyzeBackup(legacyRaw, "center-free");
    expect(legacyAnalysis.valid).toBe(true);
    expect(legacyAnalysis.detectedFormat).toBe("legacy-v0");
    expect(legacyAnalysis.schemaVersion).toBe(0);
    expect(legacyAnalysis.normalizedBackup?.tables.students).toHaveLength(1);

    // 2. Water Association file rejected cleanly
    const waterBackup = JSON.stringify({
      version: 1,
      appName: "WaterAssociationManager",
      exportedAt: new Date().toISOString(),
      data: { settings: [], members: [{ id: "m1" }] },
    });
    const waterAnalysis = await analyzeBackup(waterBackup, "center-free");
    expect(waterAnalysis.valid).toBe(false);
    expect(
      waterAnalysis.problems.some((p) =>
        p.includes("WaterAssociationManager"),
      ),
    ).toBe(true);

    // 3. Wrong Free sub-app rejected (schedule file into center-free)
    const scheduleBackup = await buildBackup("center-schedule");
    const wrongAppAnalysis = await analyzeBackup(
      JSON.stringify(scheduleBackup),
      "center-free",
    );
    expect(wrongAppAnalysis.valid).toBe(false);

    // 4. Higher schemaVersion rejected
    const futureBackup = JSON.stringify({
      app: "center-free",
      schemaVersion: SUPPORTED_SCHEMA_VERSION + 1,
      exportedAt: new Date().toISOString(),
      tables: { students: [] },
    });
    const futureAnalysis = await analyzeBackup(futureBackup, "center-free");
    expect(futureAnalysis.valid).toBe(false);
    expect(
      futureAnalysis.problems.some((p) => p.includes("Unsupported schemaVersion")),
    ).toBe(true);

    // 5. Truncated JSON rejected cleanly
    const truncated = await analyzeBackup('{"app":"center-free","tables":', "center-free");
    expect(truncated.valid).toBe(false);
    expect(truncated.detectedFormat).toBe("invalid");
  });

  it("Replace transaction rolls back cleanly on injected error and leaves data unchanged", async () => {
    const now = Date.now();
    await studentActions.create({
      id: "keep-stu",
      name: "Original Student",
      createdAt: now,
      updatedAt: now,
    });

    const incoming = JSON.stringify({
      app: "center-free",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      tables: {
        students: [
          { id: "new-stu", name: "Replacement", createdAt: now, updatedAt: now + 10 },
        ],
      },
    });
    const analysis = await analyzeBackup(incoming, "center-free");

    await expect(
      executeImportBackup(analysis, "replace", {
        beforeCommit: async () => {
          throw new Error("Simulated mid-import failure");
        },
      }),
    ).rejects.toThrow("Simulated mid-import failure");

    // Original data must remain completely intact!
    const existing = await getDb().students.toArray();
    expect(existing.map((s) => s.id)).toEqual(["keep-stu"]);
  });

  it("Merge keeps newer updatedAt, never deletes existing records, and Undo restores pre-import state", async () => {
    const base = 1_700_000_000_000;
    await studentActions.create({
      id: "stu-keep-local-newer",
      name: "Local Newer",
      createdAt: base,
      updatedAt: base + 5000,
    });
    await studentActions.create({
      id: "stu-update-from-file",
      name: "Local Older",
      createdAt: base,
      updatedAt: base + 1000,
    });
    await studentActions.create({
      id: "stu-only-local",
      name: "Local Only",
      createdAt: base,
      updatedAt: base,
    });

    const incoming = JSON.stringify({
      app: "center-free",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      tables: {
        students: [
          {
            id: "stu-keep-local-newer",
            name: "File Stale",
            createdAt: base,
            updatedAt: base + 2000,
          },
          {
            id: "stu-update-from-file",
            name: "File Newer",
            createdAt: base,
            updatedAt: base + 9000,
          },
          {
            id: "stu-added-from-file",
            name: "File Added",
            createdAt: base,
            updatedAt: base + 1000,
          },
        ],
      },
    });

    const analysis = await analyzeBackup(incoming, "center-free");
    const mergeRes = await executeImportBackup(analysis, "merge");

    expect(mergeRes.perTable.students).toEqual({
      added: 1,
      replaced: 1,
      skipped: 1,
    });

    const db = getDb();
    expect((await db.students.get("stu-keep-local-newer"))?.name).toBe(
      "Local Newer",
    );
    expect((await db.students.get("stu-update-from-file"))?.name).toBe(
      "File Newer",
    );
    expect((await db.students.get("stu-added-from-file"))?.name).toBe(
      "File Added",
    );
    expect((await db.students.get("stu-only-local"))?.name).toBe("Local Only");

    // Undo restores exact pre-merge state
    await undoLastImport("center-free");
    expect((await db.students.get("stu-update-from-file"))?.name).toBe(
      "Local Older",
    );
    expect(await db.students.get("stu-added-from-file")).toBeUndefined();
  });

  it("snapshots DB keeps only the newest 5 snapshots and diag reports them", async () => {
    const emptyValid = JSON.stringify({
      app: "center-free",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      tables: {},
    });

    for (let i = 0; i < MAX_SNAPSHOTS + 3; i++) {
      const analysis = await analyzeBackup(emptyValid, "center-free");
      await executeImportBackup(analysis, "merge", {
        reason: `import-${i}`,
      });
    }

    const snapshots = await listSafetySnapshots();
    expect(snapshots).toHaveLength(MAX_SNAPSHOTS);
    expect(snapshots[0].reason).toBe(`import-${MAX_SNAPSHOTS + 2}`);

    const diag = (await runDiag("import")) as {
      supportedSchemaVersion: number;
      snapshotCount: number;
      snapshots: Array<{ createdAt: number; size: number }>;
    };
    expect(diag.supportedSchemaVersion).toBe(1);
    expect(diag.snapshotCount).toBe(MAX_SNAPSHOTS);
    expect(diag.snapshots[0].size).toBeGreaterThan(0);
  });
});
