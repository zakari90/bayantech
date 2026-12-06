/* eslint-disable @typescript-eslint/no-explicit-any */
import Dexie from "dexie";
import { log, registerDiag } from "@/freelib/diag";
import { ChangeLogEntry, ChangeLogOp, getDb } from "./dbSchema";

export const TRACKED_TABLES = new Set([
  "students",
  "teachers",
  "receipts",
  "subjects",
]);

export const MAX_CHANGELOG_ROWS = 20_000;
export const PRUNE_BATCH_SIZE = 1_000;

const SENSITIVE_KEYS = new Set(["password"]);
const IGNORED_DIFF_KEYS = new Set(["updatedAt", "createdAt", "password"]);

export function sanitizeForAudit(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForAudit(item));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key)) continue;
      out[key] = sanitizeForAudit(val);
    }
    return out;
  }
  return value;
}

export function diffChanges(
  oldRecord: Record<string, any>,
  newRecord: Record<string, any>,
): Record<string, [unknown, unknown]> {
  const diffs: Record<string, [unknown, unknown]> = {};
  const keys = new Set([
    ...Object.keys(oldRecord || {}),
    ...Object.keys(newRecord || {}),
  ]);

  for (const key of keys) {
    if (IGNORED_DIFF_KEYS.has(key)) continue;
    const prev = sanitizeForAudit(oldRecord?.[key]);
    const next = sanitizeForAudit(newRecord?.[key]);
    if (JSON.stringify(prev) !== JSON.stringify(next)) {
      diffs[key] = [prev ?? null, next ?? null];
    }
  }
  return diffs;
}

export function getLocalActor(): string {
  try {
    if (typeof localStorage === "undefined") return "local";
    const raw = localStorage.getItem("last-auth-user");
    if (!raw) return "local";
    const parsed = JSON.parse(raw) as { email?: string; id?: string };
    return parsed?.email || parsed?.id || "local";
  } catch {
    return "local";
  }
}

export async function pruneChangeLogs(
  maxRows: number = MAX_CHANGELOG_ROWS,
  batchSize: number = PRUNE_BATCH_SIZE,
): Promise<number> {
  const db = getDb();
  let totalPruned = 0;
  let total = await db.changeLog.count();

  while (total > maxRows) {
    const excess = total - maxRows;
    const toDelete = Math.min(batchSize, excess);
    const oldestKeys = await db.changeLog
      .orderBy("at")
      .limit(toDelete)
      .primaryKeys();

    if (oldestKeys.length === 0) break;
    await db.changeLog.bulkDelete(oldestKeys);
    totalPruned += oldestKeys.length;
    log("AUDIT", "pruned", { count: oldestKeys.length });
    total = await db.changeLog.count();
  }

  return totalPruned;
}

export interface LogChangeInput {
  table: string;
  recordId: string;
  op: ChangeLogOp;
  changes: unknown;
  actor?: string;
  at?: number;
}

/**
 * Append a row to the changeLog table.
 * Never throws into the caller so audit logging never blocks user writes.
 * If called inside an active Dexie transaction, queues the write until the
 * outer transaction completes to avoid IndexedDB transaction-scope conflicts.
 */
export async function logChange(entry: LogChangeInput): Promise<void> {
  try {
    if (entry.table === "users" || !TRACKED_TABLES.has(entry.table)) {
      return;
    }

    const sanitizedChanges = sanitizeForAudit(entry.changes);
    const serialized =
      typeof sanitizedChanges === "string"
        ? sanitizedChanges
        : JSON.stringify(sanitizedChanges ?? {});

    const payload: ChangeLogEntry = {
      at: entry.at ?? Date.now(),
      table: entry.table,
      recordId: entry.recordId,
      op: entry.op,
      changes: serialized,
      actor: entry.actor || getLocalActor(),
    };

    const writeRow = async () => {
      try {
        const db = getDb();
        await db.changeLog.add(payload);

        log("AUDIT", "logged", {
          table: entry.table,
          op: entry.op,
          recordId: entry.recordId,
        });

        await pruneChangeLogs();
      } catch (err) {
        log("AUDIT", "write failed", {
          message: err instanceof Error ? err.message : String(err),
        });
      }
    };

    const currentTx = Dexie.currentTransaction;
    if (currentTx && currentTx.active) {
      currentTx.on("complete", () => {
        void Dexie.ignoreTransaction(writeRow);
      });
      return;
    }

    await writeRow();
  } catch (err) {
    log("AUDIT", "write failed", {
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function getHistory(
  table: string,
  recordId: string,
): Promise<ChangeLogEntry[]> {
  const db = getDb();
  const rows = await db.changeLog
    .where("[table+recordId]")
    .equals([table, recordId])
    .toArray();

  return rows.sort((a, b) => b.at - a.at || (b.id ?? 0) - (a.id ?? 0));
}

registerDiag("audit", async () => {
  const db = getDb();
  const rows = await db.changeLog.toArray();
  const rowsByOp: Record<ChangeLogOp, number> = {
    create: 0,
    update: 0,
    delete: 0,
    restore: 0,
    void: 0,
    purge: 0,
  };

  let oldestAt: number | null = null;
  let newestAt: number | null = null;

  for (const row of rows) {
    rowsByOp[row.op] = (rowsByOp[row.op] || 0) + 1;
    if (oldestAt === null || row.at < oldestAt) oldestAt = row.at;
    if (newestAt === null || row.at > newestAt) newestAt = row.at;
  }

  return {
    totalRows: rows.length,
    rowsByOp,
    oldestAt,
    newestAt,
  };
});
