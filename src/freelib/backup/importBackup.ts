/* eslint-disable @typescript-eslint/no-explicit-any */
import Dexie, { Table } from "dexie";
import { log, registerDiag } from "@/freelib/diag";
import { getDb } from "@/freelib/dexie/dbSchema";
import { getScheduleDb } from "@/freelib/dexie/scheduleDb";
import {
  BackupAppId,
  buildBackup,
  EXCLUDED_BACKUP_TABLES,
  getKnownTablesForApp,
  stripSensitiveFields,
  SUPPORTED_SCHEMA_VERSION,
  triggerJsonDownload,
  VersionedBackup,
} from "./backupFormat";

export const SNAPSHOT_DB_NAME = "PreImportSnapshotsDB";
export const MAX_SNAPSHOTS = 5;

export interface PreImportSnapshot {
  id?: number;
  createdAt: number;
  reason: string;
  json: string;
}

export class PreImportSnapshotsDatabase extends Dexie {
  snapshots!: Table<PreImportSnapshot, number>;

  constructor() {
    super(SNAPSHOT_DB_NAME);
    this.version(1).stores({
      snapshots: "++id, createdAt",
    });
  }
}

let _snapshotsDb: PreImportSnapshotsDatabase | null = null;

export function getSnapshotsDb(): PreImportSnapshotsDatabase {
  if (!_snapshotsDb) {
    _snapshotsDb = new PreImportSnapshotsDatabase();
  }
  return _snapshotsDb;
}

export function closeSnapshotsDb(): void {
  if (_snapshotsDb) {
    _snapshotsDb.close();
    _snapshotsDb = null;
  }
}

export interface TableAnalysisStat {
  table: string;
  inFile: number;
  inApp: number;
}

export interface BackupAnalysisResult {
  valid: boolean;
  detectedFormat: "v1" | "legacy-v0" | "invalid";
  app: BackupAppId | string | null;
  expectedApp: BackupAppId;
  schemaVersion: number | null;
  exportedAt: string | null;
  problems: string[];
  tableStats: TableAnalysisStat[];
  normalizedBackup: VersionedBackup | null;
}

export interface TableImportCount {
  added: number;
  replaced: number;
  skipped: number;
}

export interface ImportExecutionResult {
  mode: "merge" | "replace";
  snapshotId?: number;
  snapshotFilename: string;
  perTable: Record<string, TableImportCount>;
  totals: TableImportCount;
}

async function readTextFromInput(input: File | string): Promise<string> {
  if (typeof input === "string") return input;
  return await input.text();
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === "object" && !Array.isArray(val);
}

/**
 * Analyze a backup JSON file or string without writing anything.
 */
export async function analyzeBackup(
  input: File | string,
  expectedApp: BackupAppId = "center-free",
): Promise<BackupAnalysisResult> {
  const problems: string[] = [];
  const knownTables = getKnownTablesForApp(expectedApp);
  const knownSet = new Set(knownTables);

  const getCurrentCounts = async (): Promise<Record<string, number>> => {
    const db: any =
      expectedApp === "center-schedule" ? getScheduleDb() : getDb();
    const counts: Record<string, number> = {};
    for (const table of knownTables) {
      try {
        counts[table] = await db.table(table).count();
      } catch {
        counts[table] = 0;
      }
    }
    return counts;
  };

  let rawText = "";
  try {
    rawText = await readTextFromInput(input);
  } catch (err) {
    problems.push(
      `Unable to read backup file: ${err instanceof Error ? err.message : String(err)}`,
    );
    log("IMPORT", "analysis result", {
      detectedFormat: "invalid",
      problems,
      counts: {},
    });
    return {
      valid: false,
      detectedFormat: "invalid",
      app: null,
      expectedApp,
      schemaVersion: null,
      exportedAt: null,
      problems,
      tableStats: [],
      normalizedBackup: null,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    problems.push("Invalid or truncated JSON file.");
    log("IMPORT", "analysis result", {
      detectedFormat: "invalid",
      problems,
      counts: {},
    });
    return {
      valid: false,
      detectedFormat: "invalid",
      app: null,
      expectedApp,
      schemaVersion: null,
      exportedAt: null,
      problems,
      tableStats: [],
      normalizedBackup: null,
    };
  }

  if (!isPlainObject(parsed)) {
    problems.push("Backup root must be a JSON object.");
    log("IMPORT", "analysis result", {
      detectedFormat: "invalid",
      problems,
      counts: {},
    });
    return {
      valid: false,
      detectedFormat: "invalid",
      app: null,
      expectedApp,
      schemaVersion: null,
      exportedAt: null,
      problems,
      tableStats: [],
      normalizedBackup: null,
    };
  }

  // Reject Water Association or other app files explicitly
  const foreignApp =
    typeof parsed.appName === "string"
      ? parsed.appName
      : typeof parsed.app === "string" && parsed.app !== expectedApp
        ? parsed.app
        : null;

  if (foreignApp) {
    problems.push(
      `Wrong application backup ("${foreignApp}"). Expected "${expectedApp}".`,
    );
  }

  const isVersionedCandidate =
    "app" in parsed || "schemaVersion" in parsed || "tables" in parsed;

  let detectedFormat: "v1" | "legacy-v0" | "invalid" = "invalid";
  let schemaVersion: number | null = null;
  let exportedAt: string | null =
    typeof parsed.exportedAt === "string" ? parsed.exportedAt : null;
  let rawTables: Record<string, unknown> | null = null;

  if (isVersionedCandidate) {
    if (typeof parsed.app !== "string") {
      problems.push('Missing "app" field in versioned backup.');
    }
    if (typeof parsed.schemaVersion !== "number" || !Number.isFinite(parsed.schemaVersion)) {
      problems.push('Missing or invalid "schemaVersion" field.');
    } else if (parsed.schemaVersion > SUPPORTED_SCHEMA_VERSION) {
      problems.push(
        `Unsupported schemaVersion (${parsed.schemaVersion}). Maximum supported version is ${SUPPORTED_SCHEMA_VERSION}.`,
      );
      schemaVersion = parsed.schemaVersion;
    } else if (parsed.schemaVersion < 1) {
      problems.push(`Invalid schemaVersion (${parsed.schemaVersion}).`);
      schemaVersion = parsed.schemaVersion;
    } else {
      schemaVersion = parsed.schemaVersion;
    }

    if (!isPlainObject(parsed.tables)) {
      problems.push('Missing or invalid "tables" object.');
    } else {
      rawTables = parsed.tables;
      if (problems.length === 0) {
        detectedFormat = "v1";
      }
    }
  } else {
    // Old format (schemaVersion 0): either { exportedAt, data: { ... } } or { <tableName>: [...] }
    const candidateTables = isPlainObject(parsed.data) ? parsed.data : parsed;
    const entries = Object.entries(candidateTables);
    if (entries.length === 0) {
      problems.push("Backup file contains no tables.");
    } else {
      rawTables = candidateTables;
      schemaVersion = 0;
      if (problems.length === 0) {
        detectedFormat = "legacy-v0";
      }
    }
  }

  const normalizedTables: Record<string, any[]> = {};
  for (const name of knownTables) {
    normalizedTables[name] = [];
  }

  const fileCounts: Record<string, number> = {};

  if (rawTables) {
    for (const [tableName, rows] of Object.entries(rawTables)) {
      if (EXCLUDED_BACKUP_TABLES.has(tableName)) {
        // Ignore excluded sensitive tables (users/syncMeta/etc.) rather than writing them
        continue;
      }

      if (!knownSet.has(tableName)) {
        problems.push(`Unknown table "${tableName}" for "${expectedApp}".`);
        continue;
      }

      if (!Array.isArray(rows)) {
        problems.push(`Table "${tableName}" must contain an array of rows.`);
        continue;
      }

      const cleaned: any[] = [];
      let rowError = false;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!isPlainObject(row)) {
          problems.push(`Table "${tableName}" row #${i} is not an object.`);
          rowError = true;
          break;
        }
        if (tableName !== "changeLog" && typeof row.id !== "string") {
          problems.push(`Table "${tableName}" row #${i} is missing string id.`);
          rowError = true;
          break;
        }
        cleaned.push(stripSensitiveFields(row));
      }

      if (!rowError) {
        normalizedTables[tableName] = cleaned;
        fileCounts[tableName] = cleaned.length;
      }
    }
  }

  if (detectedFormat !== "invalid" && problems.length > 0) {
    detectedFormat = "invalid";
  }

  const currentCounts = await getCurrentCounts();
  const tableStats: TableAnalysisStat[] = knownTables.map((table) => ({
    table,
    inFile: fileCounts[table] ?? 0,
    inApp: currentCounts[table] ?? 0,
  }));

  const valid = problems.length === 0 && detectedFormat !== "invalid";
  const normalizedBackup: VersionedBackup | null = valid
    ? {
        app: expectedApp,
        schemaVersion: SUPPORTED_SCHEMA_VERSION,
        exportedAt: exportedAt || new Date().toISOString(),
        tables: normalizedTables,
      }
    : null;

  log("IMPORT", "analysis result", {
    detectedFormat,
    counts: fileCounts,
    problems,
  });

  return {
    valid,
    detectedFormat,
    app:
      typeof parsed.app === "string"
        ? parsed.app
        : typeof parsed.appName === "string"
          ? parsed.appName
          : valid
            ? expectedApp
            : null,
    expectedApp,
    schemaVersion,
    exportedAt,
    problems,
    tableStats,
    normalizedBackup,
  };
}

/**
 * Create a pre-import safety copy in PreImportSnapshotsDB (keeping newest 5)
 * AND download `before-import-<timestamp>.json`.
 * Throws if either step fails.
 */
export async function createSafetySnapshot(
  app: BackupAppId,
  reason: string,
): Promise<{ snapshotId: number; filename: string; size: number }> {
  try {
    const currentBackup = await buildBackup(app);
    const json = JSON.stringify(currentBackup, null, 2);
    const createdAt = Date.now();
    const sdb = getSnapshotsDb();
    await sdb.open();

    const snapshotId = await sdb.snapshots.add({
      createdAt,
      reason,
      json,
    });

    // Retain only the newest 5 snapshots
    const total = await sdb.snapshots.count();
    if (total > MAX_SNAPSHOTS) {
      const oldestKeys = await sdb.snapshots
        .orderBy("createdAt")
        .limit(total - MAX_SNAPSHOTS)
        .primaryKeys();
      if (oldestKeys.length > 0) {
        await sdb.snapshots.bulkDelete(oldestKeys);
      }
    }

    const timestamp = new Date(createdAt).toISOString().replace(/[:.]/g, "-");
    const filename = `before-import-${timestamp}.json`;
    const size = triggerJsonDownload(json, filename);

    log("IMPORT", "safety copy created", {
      ok: true,
      size,
      snapshotId,
      reason,
    });

    return { snapshotId, filename, size };
  } catch (err) {
    log("IMPORT", "safety copy created", {
      ok: false,
      size: 0,
      message: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}

export async function listSafetySnapshots(): Promise<PreImportSnapshot[]> {
  const sdb = getSnapshotsDb();
  await sdb.open();
  return await sdb.snapshots.orderBy("createdAt").reverse().toArray();
}

export interface ImportOptions {
  reason?: string;
  /** Testing hook to inject an error inside the Dexie write transaction. */
  beforeCommit?: (db: Dexie) => Promise<void> | void;
}

/**
 * Execute Merge or Replace import inside ONE Dexie transaction after creating
 * a pre-import safety copy (IndexedDB snapshot + downloaded JSON file).
 */
export async function executeImportBackup(
  analysis: BackupAnalysisResult,
  mode: "merge" | "replace",
  options?: ImportOptions,
): Promise<ImportExecutionResult> {
  if (!analysis.valid || !analysis.normalizedBackup) {
    throw new Error(
      analysis.problems[0] || "Cannot import an invalid backup file.",
    );
  }

  const backup = analysis.normalizedBackup;
  const app = backup.app;
  const tableNames = getKnownTablesForApp(app);

  // Step 4: safety copy MUST succeed before touching target DB
  const snapshot = await createSafetySnapshot(
    app,
    options?.reason || `before-${mode}-import`,
  );

  const db: any = app === "center-schedule" ? getScheduleDb() : getDb();
  await db.open();
  const dexieTables = tableNames.map((name) => db.table(name));

  log("IMPORT", "import start", { mode, app });

  const perTable: Record<string, TableImportCount> = {};
  for (const name of tableNames) {
    perTable[name] = { added: 0, replaced: 0, skipped: 0 };
  }

  try {
    await db.transaction("rw", dexieTables, async () => {
      if (mode === "replace") {
        for (const name of tableNames) {
          const table = db.table(name);
          await table.clear();
          const rows = backup.tables[name] || [];
          if (rows.length > 0) {
            await table.bulkPut(rows);
          }
          perTable[name].added = rows.length;
        }
      } else {
        for (const name of tableNames) {
          const table = db.table(name);
          const rows = backup.tables[name] || [];
          if (rows.length === 0) continue;

          if (name === "changeLog") {
            const existingIds = new Set(
              (await table.toArray()).map((r: any) => r.id),
            );
            const toAdd: any[] = [];
            for (const row of rows) {
              if (typeof row.id === "number" && existingIds.has(row.id)) {
                perTable[name].skipped++;
              } else {
                toAdd.push(row);
                perTable[name].added++;
              }
            }
            if (toAdd.length > 0) {
              await table.bulkPut(toAdd);
            }
            continue;
          }

          const existingRows = await table.toArray();
          const existingMap = new Map<string, any>(
            existingRows.map((r: any) => [String(r.id), r]),
          );
          const toPut: any[] = [];

          for (const row of rows) {
            const idKey = String(row.id);
            const existing = existingMap.get(idKey);
            if (!existing) {
              toPut.push(row);
              perTable[name].added++;
            } else if (
              typeof row.updatedAt === "number" &&
              typeof existing.updatedAt === "number" &&
              row.updatedAt > existing.updatedAt
            ) {
              toPut.push(row);
              perTable[name].replaced++;
            } else {
              perTable[name].skipped++;
            }
          }

          if (toPut.length > 0) {
            await table.bulkPut(toPut);
          }
        }
      }

      if (options?.beforeCommit) {
        await options.beforeCommit(db);
      }
    });

    log("IMPORT", "transaction commit", { mode, perTable });
  } catch (err) {
    log("IMPORT", "transaction rollback", {
      mode,
      message: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }

  const totals: TableImportCount = { added: 0, replaced: 0, skipped: 0 };
  for (const counts of Object.values(perTable)) {
    totals.added += counts.added;
    totals.replaced += counts.replaced;
    totals.skipped += counts.skipped;
  }

  return {
    mode,
    snapshotId: snapshot.snapshotId,
    snapshotFilename: snapshot.filename,
    perTable,
    totals,
  };
}

/**
 * Restore the latest pre-import safety copy from PreImportSnapshotsDB.
 * Creates a new safety copy before restoring so undo itself is reversible.
 */
export async function undoLastImport(
  expectedApp: BackupAppId = "center-free",
): Promise<ImportExecutionResult> {
  log("IMPORT", "undo start", { app: expectedApp });

  const snapshots = await listSafetySnapshots();
  let targetSnapshot: PreImportSnapshot | null = null;

  for (const snap of snapshots) {
    try {
      const parsed = JSON.parse(snap.json);
      if (parsed?.app === expectedApp) {
        targetSnapshot = snap;
        break;
      }
    } catch {
      // Skip malformed snapshots
    }
  }

  if (!targetSnapshot) {
    throw new Error("No pre-import safety snapshot found to restore.");
  }

  const analysis = await analyzeBackup(targetSnapshot.json, expectedApp);
  if (!analysis.valid) {
    throw new Error("Saved safety snapshot failed validation.");
  }

  const result = await executeImportBackup(analysis, "replace", {
    reason: `undo-snapshot-${targetSnapshot.id ?? "latest"}`,
  });

  log("IMPORT", "undo end", {
    app: expectedApp,
    restoredSnapshotId: targetSnapshot.id,
  });

  return result;
}

registerDiag("import", async () => {
  const sdb = getSnapshotsDb();
  let snapshots: PreImportSnapshot[] = [];
  try {
    await sdb.open();
    snapshots = await sdb.snapshots.orderBy("createdAt").reverse().toArray();
  } catch {
    snapshots = [];
  }

  return {
    supportedSchemaVersion: SUPPORTED_SCHEMA_VERSION,
    snapshotCount: snapshots.length,
    snapshots: snapshots.map((s) => ({
      id: s.id,
      createdAt: s.createdAt,
      reason: s.reason,
      size: s.json.length,
    })),
  };
});
