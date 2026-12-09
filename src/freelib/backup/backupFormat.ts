/* eslint-disable @typescript-eslint/no-explicit-any */
import { log } from "@/freelib/diag";
import { getDb } from "@/freelib/dexie/dbSchema";
import { getScheduleDb } from "@/freelib/dexie/scheduleDb";

export const SUPPORTED_SCHEMA_VERSION = 1;

export type BackupAppId = "center-free" | "center-schedule";

export const CENTER_FREE_TABLES = [
  "centers",
  "teachers",
  "students",
  "subjects",
  "teacherSubjects",
  "studentSubjects",
  "receipts",
  "schedules",
  "changeLog",
] as const;

export const CENTER_SCHEDULE_TABLES = [
  "timetables",
  "sessions",
  "records",
  "registerMembers",
] as const;

export const EXCLUDED_BACKUP_TABLES = new Set([
  "users",
  "localAuthUsers",
  "syncMeta",
  "pushSubscriptions",
]);

export interface VersionedBackup {
  app: BackupAppId;
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, any[]>;
}

export function stripSensitiveFields(record: any): any {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return record;
  }
  const clone: Record<string, any> = {};
  for (const [k, v] of Object.entries(record)) {
    if (k === "password") continue;
    clone[k] = v;
  }
  return clone;
}

export function getKnownTablesForApp(app: BackupAppId): readonly string[] {
  return app === "center-schedule"
    ? CENTER_SCHEDULE_TABLES
    : CENTER_FREE_TABLES;
}

/**
 * Shared single builder for Free Center and Schedule JSON backups.
 * Includes every data table (including changeLog, deleted, and voided rows)
 * and excludes the users table and any password fields.
 */
export async function buildBackup(
  app: BackupAppId = "center-free",
): Promise<VersionedBackup> {
  const tableNames = getKnownTablesForApp(app);
  const db: any = app === "center-schedule" ? getScheduleDb() : getDb();

  const tables: Record<string, any[]> = {};
  const rowCounts: Record<string, number> = {};

  for (const tableName of tableNames) {
    if (EXCLUDED_BACKUP_TABLES.has(tableName)) continue;
    const rawRows = await db.table(tableName).toArray();
    const cleanedRows = rawRows.map((row: any) => stripSensitiveFields(row));
    tables[tableName] = cleanedRows;
    rowCounts[tableName] = cleanedRows.length;
  }

  const backup: VersionedBackup = {
    app,
    schemaVersion: SUPPORTED_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    tables,
  };

  const json = JSON.stringify(backup);
  const bytes =
    typeof TextEncoder !== "undefined"
      ? new TextEncoder().encode(json).length
      : json.length;

  log("EXPORT", "build", {
    app,
    tableNames: Object.keys(tables),
    rowCounts,
    bytes,
  });

  return backup;
}

export function sanitizeFileSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\\/:*?"<>|\s]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function resolveCenterBackupFilename(
  app: BackupAppId,
  backupTables?: Record<string, any[]>,
  tag?: string,
): Promise<string> {
  const year = new Date().getFullYear();
  let centerRows = backupTables?.centers;
  if (!centerRows) {
    try {
      centerRows = await getDb().table("centers").toArray();
    } catch {
      centerRows = [];
    }
  }
  const activeCenter =
    centerRows.find((c: any) => !c?.deletedAt && c?.name?.trim()) ??
    centerRows.find((c: any) => c?.name?.trim());
  const centerSlug = sanitizeFileSlug(activeCenter?.name || "") || "center";
  const parts = [centerSlug];
  if (app === "center-schedule") parts.push("schedule");
  if (tag) parts.push(tag);
  parts.push(String(year));
  return `${parts.join("-")}.json`;
}

export function triggerJsonDownload(data: unknown, filename: string): number {
  const jsonString =
    typeof data === "string" ? data : JSON.stringify(data, null, 2);
  const bytes =
    typeof TextEncoder !== "undefined"
      ? new TextEncoder().encode(jsonString).length
      : jsonString.length;

  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    URL.revokeObjectURL(url);
  }

  return bytes;
}
