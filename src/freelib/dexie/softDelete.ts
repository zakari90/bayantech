/* eslint-disable @typescript-eslint/no-explicit-any */
import { Table } from "dexie";
import { log, registerDiag } from "@/freelib/diag";
import { logChange } from "./changeLog";
import { getDb, Receipt } from "./dbSchema";

export type SoftDeletableRecord = {
  id: string;
  deletedAt?: number;
  deletedReason?: string;
};

export type VoidableReceipt = Receipt & {
  voidedAt?: number;
  voidReason?: string;
};

export type SoftDeleteTableName =
  | "centers"
  | "users"
  | "teachers"
  | "students"
  | "subjects"
  | "teacherSubjects"
  | "studentSubjects"
  | "receipts"
  | "schedules";

export type TableRef<T = any> = SoftDeleteTableName | Table<T, any> | string;

export function isActive<T extends { deletedAt?: number }>(
  record: T | null | undefined,
): record is T {
  return Boolean(record && !record.deletedAt);
}

export function isNotVoided<
  T extends { deletedAt?: number; voidedAt?: number },
>(record: T | null | undefined): record is T {
  return Boolean(record && !record.deletedAt && !record.voidedAt);
}

const SCHEDULE_TABLES = new Set([
  "timetables",
  "sessions",
  "records",
  "registerMembers",
]);

async function resolveTable<T = any>(
  table: TableRef<T>,
): Promise<{ dexieTable: Table<T, any>; tableName: string }> {
  if (typeof table !== "string") {
    return { dexieTable: table, tableName: table.name };
  }
  if (SCHEDULE_TABLES.has(table)) {
    const { getScheduleDb } = await import("./scheduleDb");
    const sdb = getScheduleDb();
    return {
      dexieTable: sdb.table<T, any>(table),
      tableName: table,
    };
  }
  const db = getDb();
  return {
    dexieTable: db.table<T, any>(table),
    tableName: table,
  };
}

/**
 * Marks a record as deleted without touching other tables.
 */
export async function softDelete(
  table: TableRef,
  id: string,
  reason?: string,
): Promise<void> {
  const { dexieTable, tableName } = await resolveTable(table);
  const trimmedReason = reason?.trim() || undefined;
  const now = Date.now();

  await dexieTable.update(id, {
    deletedAt: now,
    deletedReason: trimmedReason,
    updatedAt: now,
  } as any);

  log("SOFTDEL", "softDelete", {
    table: tableName,
    id,
    reasonLength: trimmedReason ? trimmedReason.length : 0,
  });

  await logChange({
    table: tableName,
    recordId: id,
    op: "delete",
    changes: { reason: trimmedReason || "" },
  });
}

/**
 * Restores a previously soft-deleted record.
 */
export async function restore(table: TableRef, id: string): Promise<void> {
  const { dexieTable, tableName } = await resolveTable(table);
  const now = Date.now();

  await dexieTable.update(id, {
    deletedAt: undefined,
    deletedReason: undefined,
    updatedAt: now,
  } as any);

  log("SOFTDEL", "restore", {
    table: tableName,
    id,
  });

  await logChange({
    table: tableName,
    recordId: id,
    op: "restore",
    changes: { restoredAt: now },
  });
}

/**
 * Voids a payment/receipt while keeping the row visible (struck-through).
 * Requires a reason of at least 3 characters.
 */
export async function voidPayment(id: string, reason: string): Promise<void> {
  const trimmedReason = reason.trim();
  if (trimmedReason.length < 3) {
    throw new Error("Void reason must be at least 3 characters");
  }

  const db = getDb();
  const existing = await db.receipts.get(id);
  if (!existing || existing.deletedAt) {
    throw new Error("Payment receipt not found");
  }
  if (existing.voidedAt) {
    throw new Error("Payment is already voided");
  }

  const now = Date.now();
  await db.receipts.update(id, {
    voidedAt: now,
    voidReason: trimmedReason,
    updatedAt: now,
  });

  log("SOFTDEL", "void", {
    id,
    reasonLength: trimmedReason.length,
  });

  await logChange({
    table: "receipts",
    recordId: id,
    op: "void",
    changes: { reason: trimmedReason },
  });
}

/**
 * Lists all soft-deleted records in the given table, newest deleted first.
 */
export async function listDeleted<T extends SoftDeletableRecord = any>(
  table: TableRef<T>,
): Promise<T[]> {
  const { dexieTable } = await resolveTable<T>(table);
  const all = await dexieTable.toArray();
  return all
    .filter((r) => Boolean(r?.deletedAt))
    .sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0));
}

/**
 * The ONLY function allowed to permanently hard-delete a record.
 * Requires the record to be soft-deleted (or cleans up deleted row from Trash).
 */
export async function purgeDeleted(table: TableRef, id: string): Promise<void> {
  const { dexieTable, tableName } = await resolveTable(table);
  const existing = await dexieTable.get(id);
  if (!existing) return;

  if (!existing.deletedAt) {
    throw new Error("Only soft-deleted records can be permanently deleted");
  }

  await dexieTable.delete(id);

  log("SOFTDEL", "purge", {
    table: tableName,
    id,
  });

  await logChange({
    table: tableName,
    recordId: id,
    op: "purge",
    changes: { purgedAt: Date.now() },
  });
}

registerDiag("softdelete", async () => {
  const db = getDb();
  const centerTables = [
    "students",
    "teachers",
    "subjects",
    "receipts",
    "schedules",
    "centers",
    "teacherSubjects",
    "studentSubjects",
  ] as const;

  const summary: Record<
    string,
    { active: number; deleted: number; voided: number }
  > = {};

  for (const name of centerTables) {
    const rows = await db.table(name).toArray();
    let active = 0;
    let deleted = 0;
    let voided = 0;

    for (const r of rows as any[]) {
      if (r.deletedAt) {
        deleted++;
      } else {
        active++;
        if (r.voidedAt) {
          voided++;
        }
      }
    }
    summary[name] = { active, deleted, voided };
  }

  try {
    const { getScheduleDb, isScheduleDatabaseCreated } = await import(
      "./scheduleDb"
    );
    if (await isScheduleDatabaseCreated()) {
      const sdb = getScheduleDb();
      for (const name of [
        "timetables",
        "sessions",
        "records",
        "registerMembers",
      ] as const) {
        const rows = await sdb.table(name).toArray();
        let active = 0;
        let deleted = 0;
        for (const r of rows as any[]) {
          if (r.deletedAt) deleted++;
          else active++;
        }
        summary[name] = { active, deleted, voided: 0 };
      }
    }
  } catch {
    // Schedule DB optional if not initialized
  }

  return summary;
});
