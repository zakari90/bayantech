const EXCLUDED_TABLES = ["users", "localAuthUsers", "syncMeta", "pushSubscriptions"];

/**
 * Fetches all data from the provided local database and triggers a browser download.
 * @param db The Dexie database instance
 * @param prefix Filename prefix (e.g., "database_export" or "database_autosave")
 */
export async function performDatabaseExportGeneric(db: any, prefix: string = "database_export") {
  const allData: Record<string, any[]> = {};

  // Get all table names from the schema
  const tableNames = db.tables.map((table: any) => table.name);

  for (const tableName of tableNames) {
    if (EXCLUDED_TABLES.includes(tableName)) continue;
    
    try {
      const records = await db.table(tableName).toArray();
      if (records.length > 0) {
        allData[tableName] = records;
      }
    } catch (error) {
      console.error(`Failed to export table ${tableName}:`, error);
    }
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `${prefix}_${timestamp}.json`;

  const jsonString = JSON.stringify(allData, null, 2);
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Version-specific helpers
import { localDb as proDb } from "@/lib/dexie/dbSchema";
import { getDb } from "@/freelib/dexie/dbSchema";
import { folderSettingsDb } from "@/freelib/backup/folderBackup";
import {
  BackupAppId,
  buildBackup,
  triggerJsonDownload,
} from "@/freelib/backup/backupFormat";

const EXPORT_FILE_KEY_PREFIX = "exportFile_";

function hasSaveFilePicker(): boolean {
  return typeof window !== "undefined" && "showSaveFilePicker" in window;
}

function sanitizeFileSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\\/:*?"<>|\s]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function resolveCenterBackupFilename(
  app: BackupAppId,
  backupTables: Record<string, any[]>,
): Promise<string> {
  const year = new Date().getFullYear();
  let centerRows = backupTables.centers;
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
  return app === "center-schedule"
    ? `${centerSlug}-schedule-${year}.json`
    : `${centerSlug}-${year}.json`;
}

async function writeTextToFileHandle(handle: any, text: string): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
}

async function tryOverwriteStoredExportHandle(
  app: BackupAppId,
  filename: string,
  text: string,
  allowPrompt: boolean,
): Promise<boolean> {
  if (!hasSaveFilePicker()) return false;
  const key = `${EXPORT_FILE_KEY_PREFIX}${app}`;
  try {
    const rec = await folderSettingsDb.table("kv").get(key);
    const handle = rec?.handle;
    if (!handle || handle.name !== filename) return false;

    let perm = await handle.queryPermission({ mode: "readwrite" });
    if (perm !== "granted" && allowPrompt) {
      perm = await handle.requestPermission({ mode: "readwrite" });
    }
    if (perm !== "granted") return false;

    await writeTextToFileHandle(handle, text);
    return true;
  } catch {
    return false;
  }
}

async function performVersionedBackupDownload(
  app: BackupAppId,
  allowPicker: boolean,
): Promise<boolean> {
  const backup = await buildBackup(app);
  const filename = await resolveCenterBackupFilename(app, backup.tables);
  const text = JSON.stringify(backup, null, 2);

  if (await tryOverwriteStoredExportHandle(app, filename, text, allowPicker)) {
    return true;
  }

  if (allowPicker && hasSaveFilePicker()) {
    let handle: any;
    try {
      handle = await (window as any).showSaveFilePicker({
        id: `center-export-${app}`,
        suggestedName: filename,
        types: [
          {
            description: "JSON Backup",
            accept: { "application/json": [".json"] },
          },
        ],
      });
    } catch (err: any) {
      if (err?.name === "AbortError") {
        return false;
      }
      // SecurityError (expired gesture) or unsupported picker falls back to <a download>
      handle = null;
    }

    if (handle) {
      await writeTextToFileHandle(handle, text);
      try {
        await folderSettingsDb
          .table("kv")
          .put({ key: `${EXPORT_FILE_KEY_PREFIX}${app}`, handle });
      } catch {
        // Ignore non-critical persistence errors so the written file still succeeds
      }
      return true;
    }
  }

  triggerJsonDownload(backup, filename);
  return true;
}

export const performFreeDatabaseExport = () =>
  performVersionedBackupDownload("center-free", true);
export const performFreeAutoBackup = () =>
  performVersionedBackupDownload("center-free", false);

export const performProDatabaseExport = () =>
  performDatabaseExportGeneric(proDb, "database_export");
export const performProAutoBackup = () =>
  performDatabaseExportGeneric(proDb, "database_autosave");

export const performScheduleDatabaseExport = () =>
  performVersionedBackupDownload("center-schedule", true);
export const performScheduleAutoBackup = () =>
  performVersionedBackupDownload("center-schedule", false);

/**
 * Combined backup for the schedule page (Backups both center data and schedule data)
 */
export async function performCombinedScheduleBackup() {
  await performFreeAutoBackup();
  await performScheduleAutoBackup();
}
