import Dexie from "dexie";
import { beforeEach, describe, expect, it } from "vitest";
import {
  AppDatabase,
  closeLocalDb,
  DB_NAME,
  getDb,
  ReceiptType,
} from "@/freelib/dexie/dbSchema";
import {
  exportLocalDataAsJson,
  receiptActions,
  studentActions,
} from "@/freelib/dexie/freedexieaction";
import {
  listDeleted,
  purgeDeleted,
  restore,
  softDelete,
  voidPayment,
} from "@/freelib/dexie/softDelete";
import { checkPaymentStatus } from "@/freelib/payment-utils";
import { runDiag } from "@/freelib/diag";

describe("softDelete, voidPayment, upgrade & export", () => {
  beforeEach(async () => {
    closeLocalDb();
    await Dexie.delete(DB_NAME);
    const db = getDb();
    await db.open();
  });

  it("softDelete and restore round trip preserves payments", async () => {
    const now = Date.now();
    await studentActions.create({
      id: "stu-1",
      name: "Alice",
      createdAt: now,
      updatedAt: now,
    });
    await receiptActions.create({
      id: "rec-1",
      receiptNumber: "RCP-001",
      amount: 350,
      type: ReceiptType.STUDENT_PAYMENT,
      date: now,
      studentId: "stu-1",
      createdAt: now,
      updatedAt: now,
    });

    await studentActions.deleteLocal("stu-1", "Moved city");

    // Excluded from active reads
    expect(await studentActions.getAll()).toHaveLength(0);
    expect(await studentActions.getLocal("stu-1")).toBeUndefined();

    // Row still exists in Dexie and appears in Trash
    const rawStudent = await getDb().students.get("stu-1");
    expect(rawStudent?.deletedAt).toBeTypeOf("number");
    expect(rawStudent?.deletedReason).toBe("Moved city");

    const deletedRows = await listDeleted("students");
    expect(deletedRows.map((s) => s.id)).toEqual(["stu-1"]);

    // Soft-delete does not touch receipts
    expect(await receiptActions.getAll()).toHaveLength(1);

    // Restore brings student back with receipts intact
    await restore("students", "stu-1");
    const activeStudents = await studentActions.getAll();
    expect(activeStudents.map((s) => s.id)).toEqual(["stu-1"]);
    expect(await listDeleted("students")).toHaveLength(0);
    expect((await receiptActions.getAll())[0].id).toBe("rec-1");
  });

  it("voidPayment requires reason >= 3 chars, blocks edits, and excludes voided amount from sum", async () => {
    const now = Date.now();
    await receiptActions.create({
      id: "rec-ok",
      receiptNumber: "RCP-100",
      amount: 200,
      type: ReceiptType.STUDENT_PAYMENT,
      date: now,
      studentId: "stu-1",
      createdAt: now,
      updatedAt: now,
    });
    await receiptActions.create({
      id: "rec-void",
      receiptNumber: "RCP-101",
      amount: 500,
      type: ReceiptType.STUDENT_PAYMENT,
      date: now,
      studentId: "stu-1",
      createdAt: now,
      updatedAt: now,
    });

    await expect(voidPayment("rec-void", "no")).rejects.toThrow();
    await voidPayment("rec-void", "Duplicate receipt entry");

    // Voided receipt remains visible in list but excluded from sum
    const allReceipts = await receiptActions.getAll();
    expect(allReceipts).toHaveLength(2);
    const status = checkPaymentStatus(allReceipts, 1, 31);
    expect(status.amountPaid).toBe(200);

    // Cannot edit a voided payment
    await expect(
      receiptActions.update("rec-void", { amount: 999 }),
    ).rejects.toThrow("Cannot edit a voided payment");
  });

  it("exportLocalDataAsJson still includes deleted and voided rows", async () => {
    const now = Date.now();
    await studentActions.create({
      id: "stu-del",
      name: "Deleted Student",
      createdAt: now,
      updatedAt: now,
    });
    await softDelete("students", "stu-del", "Cleanup");

    await receiptActions.create({
      id: "rec-void-exp",
      receiptNumber: "RCP-202",
      amount: 150,
      type: ReceiptType.STUDENT_PAYMENT,
      date: now,
      createdAt: now,
      updatedAt: now,
    });
    await voidPayment("rec-void-exp", "Entered by mistake");

    const exported = await exportLocalDataAsJson();
    expect(exported.data.students).toHaveLength(1);
    expect((exported.data.students[0] as { deletedAt?: number }).deletedAt).toBeDefined();
    expect(exported.data.receipts).toHaveLength(1);
    expect((exported.data.receipts[0] as { voidedAt?: number }).voidedAt).toBeDefined();
    expect(Array.isArray(exported.data.changeLog)).toBe(true);
    expect(exported.data.changeLog.length).toBeGreaterThan(0);

    const diag = (await runDiag("softdelete")) as Record<
      string,
      { active: number; deleted: number; voided: number }
    >;
    expect(diag.students).toEqual({ active: 0, deleted: 1, voided: 0 });
    expect(diag.receipts).toEqual({ active: 1, deleted: 0, voided: 1 });
  });

  it("upgrade from version 1 keeps all existing rows intact", async () => {
    closeLocalDb();
    await Dexie.delete(DB_NAME);

    // Create old v1 schema directly and insert a student row
    const legacyDb = new Dexie(DB_NAME);
    legacyDb.version(1).stores({
      centers: "id, adminId, updatedAt",
      users: "id, &email, role, updatedAt",
      teachers: "id, email, updatedAt",
      students: "id, email, grade, updatedAt",
      subjects: "id, centerId, grade, [centerId+grade], updatedAt",
      teacherSubjects: "id, teacherId, subjectId, [teacherId+subjectId], updatedAt",
      studentSubjects:
        "id, studentId, subjectId, teacherId, [studentId+subjectId], [studentId+teacherId], [subjectId+teacherId], updatedAt",
      receipts:
        "id, &receiptNumber, studentId, teacherId, adminId, type, date, [studentId+date], [teacherId+date], [type+date], updatedAt",
      schedules:
        "id, teacherId, subjectId, centerId, adminId, day, [centerId+day], [teacherId+day], [subjectId+day], updatedAt",
    });
    await legacyDb.open();
    const now = Date.now();
    await legacyDb.table("students").add({
      id: "legacy-stu-1",
      name: "Legacy Student",
      createdAt: now,
      updatedAt: now,
    });
    legacyDb.close();

    // Open with AppDatabase (v3)
    const upgradedDb = new AppDatabase();
    await upgradedDb.open();
    const restoredStudent = await upgradedDb.students.get("legacy-stu-1");
    expect(restoredStudent?.name).toBe("Legacy Student");
    expect(upgradedDb.verno).toBe(3);
    expect(await upgradedDb.changeLog.count()).toBe(0);
    upgradedDb.close();
  });

  it("purgeDeleted removes soft-deleted rows permanently and blocks active purge", async () => {
    const now = Date.now();
    await studentActions.create({
      id: "stu-purge",
      name: "Temp Student",
      createdAt: now,
      updatedAt: now,
    });

    await expect(purgeDeleted("students", "stu-purge")).rejects.toThrow();

    await softDelete("students", "stu-purge", "Duplicate");
    await purgeDeleted("students", "stu-purge");

    expect(await getDb().students.get("stu-purge")).toBeUndefined();
    expect(await listDeleted("students")).toHaveLength(0);
  });
});
