import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeLocalDb,
  DB_NAME,
  getDb,
  Role,
} from "@/freelib/dexie/dbSchema";
import {
  getHistory,
  logChange,
  pruneChangeLogs,
} from "@/freelib/dexie/changeLog";
import {
  receiptActions,
  studentActions,
  userActions,
} from "@/freelib/dexie/freedexieaction";
import { restore, voidPayment } from "@/freelib/dexie/softDelete";
import { runDiag } from "@/freelib/diag";

describe("changeLog audit history", () => {
  beforeEach(async () => {
    closeLocalDb();
    await Dexie.delete(DB_NAME);
    const db = getDb();
    await db.open();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("update logs only changed fields with [old, new]", async () => {
    const now = Date.now();
    await studentActions.create({
      id: "stu-audit-1",
      name: "Youssef",
      grade: "1BAC",
      phone: "0600000000",
      createdAt: now,
      updatedAt: now,
    });

    await studentActions.update("stu-audit-1", {
      grade: "2BAC",
      updatedAt: now + 1000,
    });

    const history = await getHistory("students", "stu-audit-1");
    expect(history).toHaveLength(2);

    const updateEntry = history.find((h) => h.op === "update");
    expect(updateEntry).toBeDefined();
    const parsedChanges = JSON.parse(updateEntry!.changes);
    expect(parsedChanges).toEqual({
      grade: ["1BAC", "2BAC"],
    });
  });

  it("records void and delete/restore entries in getHistory", async () => {
    const now = Date.now();
    await receiptActions.create({
      id: "rec-hist-1",
      receiptNumber: "RCP-H1",
      amount: 400,
      type: "STUDENT_PAYMENT" as never,
      date: now,
      createdAt: now,
      updatedAt: now,
    });
    await voidPayment("rec-hist-1", "Refunded parent");

    const receiptHistory = await getHistory("receipts", "rec-hist-1");
    expect(receiptHistory.map((e) => e.op)).toContain("void");

    await studentActions.create({
      id: "stu-hist-2",
      name: "Salma",
      createdAt: now,
      updatedAt: now,
    });
    await studentActions.deleteLocal("stu-hist-2", "Left early");
    await restore("students", "stu-hist-2");

    const studentHistory = await getHistory("students", "stu-hist-2");
    const ops = studentHistory.map((e) => e.op);
    expect(ops).toContain("delete");
    expect(ops).toContain("restore");
  });

  it("failure in logChange does not throw into caller", async () => {
    const now = Date.now();
    await studentActions.create({
      id: "stu-nofail",
      name: "Karim",
      grade: "A",
      createdAt: now,
      updatedAt: now,
    });

    const db = getDb();
    vi.spyOn(db.changeLog, "add").mockRejectedValueOnce(
      new Error("QuotaExceededError"),
    );

    await expect(
      studentActions.update("stu-nofail", { grade: "B", updatedAt: now + 500 }),
    ).resolves.toBe(1);

    // Confirm user write still succeeded
    const saved = await studentActions.getLocal("stu-nofail");
    expect(saved?.grade).toBe("B");
  });

  it("pruning keeps only the newest rows", async () => {
    const db = getDb();
    const baseAt = 1_700_000_000_000;
    for (let i = 0; i < 15; i++) {
      await db.changeLog.add({
        at: baseAt + i * 1000,
        table: "students",
        recordId: `s-${i}`,
        op: "create",
        changes: JSON.stringify({ idx: i }),
        actor: "local",
      });
    }

    const pruned = await pruneChangeLogs(10, 3);
    expect(pruned).toBe(5);
    expect(await db.changeLog.count()).toBe(10);

    const remaining = await db.changeLog.orderBy("at").toArray();
    expect(remaining[0].at).toBe(baseAt + 5 * 1000);
    expect(remaining[remaining.length - 1].at).toBe(baseAt + 14 * 1000);

    const diag = (await runDiag("audit")) as {
      totalRows: number;
      rowsByOp: Record<string, number>;
      oldestAt: number | null;
      newestAt: number | null;
    };
    expect(diag.totalRows).toBe(10);
    expect(diag.rowsByOp.create).toBe(10);
    expect(diag.oldestAt).toBe(baseAt + 5 * 1000);
    expect(diag.newestAt).toBe(baseAt + 14 * 1000);
  });

  it("passwords never appear in any log row and users table is not tracked", async () => {
    const now = Date.now();
    await userActions.create({
      id: "usr-1",
      email: "admin@test.local",
      password: "super-secret-password",
      name: "Admin",
      role: Role.ADMIN,
      createdAt: now,
      updatedAt: now,
    });
    await logChange({
      table: "users",
      recordId: "usr-1",
      op: "create",
      changes: { password: "super-secret-password" },
    });
    await logChange({
      table: "students",
      recordId: "stu-pass-test",
      op: "create",
      changes: { name: "Test", password: "leaked-password" },
    });

    const allLogs = await getDb().changeLog.toArray();
    expect(allLogs.some((r) => r.table === "users")).toBe(false);
    expect(
      allLogs.some(
        (r) =>
          r.changes.includes("super-secret-password") ||
          r.changes.includes("leaked-password"),
      ),
    ).toBe(false);
  });
});
