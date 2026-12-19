/* eslint-disable @typescript-eslint/no-explicit-any */
import Dexie from "dexie";
import { log, registerDiag } from "@/freelib/diag";
import {
  isScheduleDatabaseCreated,
  isScheduleDbInitialized,
} from "@/freelib/dexie/scheduleDb";
import { buildBackup } from "./backupFormat";
import { markBackupDone } from "./backupStatus";
import {
  getAutoSaveFileState,
  isAutoSaveFileReadyCached,
  syncAutoSaveFile,
} from "./autoSaveFile";
import {
  getFolderBackupPrefix,
  getFolderState,
  isFolderReadyCached,
  listFolderFiles,
  setFolderReadyCache,
  writeFolderBackup,
} from "./folderBackup";

export type BackupTriggerReason =
  | "debounce"
  | "manual"
  | "startup"
  | "flush"
  | "retry";

export interface FolderBackupStoreSnapshot {
  ok: boolean | null;
  at?: number;
  reason?: string;
  targetName?: string;
  message?: string;
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  lastFailureReason: string | null;
}

export const LAST_CHANGE_AT_KEY = "last_change_at";
export const FOLDER_LAST_SUCCESS_KEY = "folder_backup_last_success_at";
export const FOLDER_DELAY_KEY = "folder_backup_delay_ms";
export const DEFAULT_FOLDER_DELAY_MS = 5000;
const RETRY_DELAY_MS = 60_000;

let snapshot: FolderBackupStoreSnapshot = {
  ok: null,
  lastSuccessAt: null,
  lastFailureAt: null,
  lastFailureReason: null,
};

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function updateSnapshot(patch: Partial<FolderBackupStoreSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  notifyListeners();
}

export function subscribeFolderBackup(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getFolderBackupSnapshot(): FolderBackupStoreSnapshot {
  return snapshot;
}

export function getFolderBackupDelayMs(): number {
  try {
    if (typeof localStorage === "undefined") return DEFAULT_FOLDER_DELAY_MS;
    const raw = localStorage.getItem(FOLDER_DELAY_KEY);
    const num = raw ? Number(raw) : NaN;
    return Number.isFinite(num) && num > 0 ? num : DEFAULT_FOLDER_DELAY_MS;
  } catch {
    return DEFAULT_FOLDER_DELAY_MS;
  }
}

function readStoredTimestamp(key: string): number | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(key);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let isWriting = false;
let dirtyAfterWrite = false;
let pendingPromise: Promise<void> | null = null;

function clearDebounceTimer() {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

function clearRetryTimer() {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

async function performSingleWrite(
  reason: BackupTriggerReason,
  isRetry = false,
): Promise<void> {
  if (isWriting) {
    dirtyAfterWrite = true;
    log("FOLDER", "single-flight dirty", { reason });
    return pendingPromise ?? Promise.resolve();
  }

  isWriting = true;
  const runLoop = (async () => {
    let currentReason: BackupTriggerReason = reason;
    let firstPass = true;

    try {
      while (firstPass || dirtyAfterWrite) {
        firstPass = false;
        dirtyAfterWrite = false;

        try {
          const [folder, autoFile, scheduleAutoFile] = await Promise.all([
            getFolderState(),
            getAutoSaveFileState("center-free"),
            getAutoSaveFileState("center-schedule"),
          ]);

          const hasReadyTarget =
            folder.state === "ready" ||
            autoFile.state === "ready" ||
            scheduleAutoFile.state === "ready";

          if (!hasReadyTarget) {
            const needsPermission =
              folder.state === "needs-permission" ||
              autoFile.state === "needs-permission" ||
              scheduleAutoFile.state === "needs-permission";
            const allUnsupported =
              folder.state === "unsupported" &&
              autoFile.state === "unsupported";
            const errCode = needsPermission
              ? "PERMISSION"
              : allUnsupported
                ? "UNSUPPORTED"
                : "NO_FOLDER";
            updateSnapshot({
              ok: false,
              reason: errCode,
              lastFailureAt: Date.now(),
              lastFailureReason: errCode,
            });
            break;
          }

          log("FOLDER", "write start", { reason: currentReason });
          const scheduleDbCreated =
            isScheduleDbInitialized() && (await isScheduleDatabaseCreated());
          const payload = await buildBackup("center-free");
          let targetName: string | undefined;

          if (folder.state === "ready") {
            await writeFolderBackup(payload, "center-free");
            targetName = `${getFolderBackupPrefix("center-free")}-latest.json`;
            if (scheduleDbCreated) {
              const schedulePayload = await buildBackup("center-schedule");
              await writeFolderBackup(schedulePayload, "center-schedule");
            }
          }

          if (autoFile.state === "ready") {
            const res = await syncAutoSaveFile("center-free", payload);
            if (res.written && res.name) {
              targetName = res.name;
            }
          }

          if (scheduleAutoFile.state === "ready" && scheduleDbCreated) {
            await syncAutoSaveFile("center-schedule");
          }

          // Call markBackupDone ONLY AFTER verified writes succeed
          const doneAt = Date.now();
          markBackupDone(folder.state === "ready" ? "folder" : "auto-file");
          try {
            if (typeof localStorage !== "undefined") {
              localStorage.setItem(FOLDER_LAST_SUCCESS_KEY, String(doneAt));
            }
          } catch {
            // Ignore localStorage error
          }

          clearRetryTimer();
          updateSnapshot({
            ok: true,
            at: doneAt,
            reason: currentReason,
            targetName,
            message: undefined,
            lastSuccessAt: doneAt,
          });
          log("FOLDER", "success", { reason: currentReason, at: doneAt });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const code =
            message === "PERMISSION"
              ? "PERMISSION"
              : message === "NO_FOLDER"
                ? "NO_FOLDER"
                : "WRITE_FAILED";

          if (code === "PERMISSION") {
            setFolderReadyCache(false);
          }

          const failAt = Date.now();
          updateSnapshot({
            ok: false,
            reason: code,
            message,
            lastFailureAt: failAt,
            lastFailureReason: code,
          });
          log("FOLDER", "failure", {
            reason: currentReason,
            code,
            message,
          });

          if (code === "WRITE_FAILED" && !isRetry && retryTimer === null) {
            log("FOLDER", "retry scheduled", { delayMs: RETRY_DELAY_MS });
            retryTimer = setTimeout(() => {
              retryTimer = null;
              log("FOLDER", "retry fired");
              void performSingleWrite("retry", true);
            }, RETRY_DELAY_MS);
          }
        }

        currentReason = "debounce";
      }
    } finally {
      isWriting = false;
      pendingPromise = null;
    }
  })();

  pendingPromise = runLoop;
  return runLoop;
}

/**
 * Request a debounced (or immediate, if reason !== "debounce") folder backup.
 */
export function requestFolderBackup(
  reason: BackupTriggerReason = "debounce",
): Promise<void> {
  if (reason !== "debounce") {
    clearDebounceTimer();
    return performSingleWrite(reason);
  }

  const delay = getFolderBackupDelayMs();
  const hadTimer = debounceTimer !== null;
  clearDebounceTimer();

  log("FOLDER", hadTimer ? "timer reset" : "timer started", { ms: delay });

  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void performSingleWrite("debounce");
  }, delay);

  return Promise.resolve();
}

export async function runStartupCatchUp(): Promise<boolean> {
  try {
    const [folder, autoFile] = await Promise.all([
      getFolderState(),
      getAutoSaveFileState("center-free"),
    ]);
    const lastChangeAt = readStoredTimestamp(LAST_CHANGE_AT_KEY) ?? 0;
    const lastBackupAt = readStoredTimestamp(FOLDER_LAST_SUCCESS_KEY) ?? 0;
    const anyReady = folder.state === "ready" || autoFile.state === "ready";
    const shouldRun = anyReady && lastChangeAt > lastBackupAt;

    log("FOLDER", "startup catch-up decision", {
      lastChangeAt,
      lastBackupAt,
      state: folder.state,
      decision: shouldRun ? "run" : "skip",
    });

    if (lastBackupAt > 0 && snapshot.lastSuccessAt === null) {
      updateSnapshot({ lastSuccessAt: lastBackupAt });
    }

    if (shouldRun) {
      await performSingleWrite("startup");
      return true;
    }
    return false;
  } catch (err) {
    log("FOLDER", "failure", {
      reason: "startup",
      code: "WRITE_FAILED",
      message: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

export function flushPendingFolderBackup(): Promise<void> {
  const pending = debounceTimer !== null;
  log("FOLDER", "flush", { pending: pending ? "yes" : "no" });
  if (!pending) return Promise.resolve();
  clearDebounceTimer();
  return performSingleWrite("flush");
}

// Per-second hook invocation counter
let hookCounterWindowSec = 0;
let hookCounterInSec = 0;

function recordHookTrigger(tableName: string, op: string) {
  if (!isFolderReadyCached() && !isAutoSaveFileReadyCached()) return;

  const sec = Math.floor(Date.now() / 1000);
  if (sec !== hookCounterWindowSec) {
    hookCounterWindowSec = sec;
    hookCounterInSec = 0;
  }
  hookCounterInSec++;
  log("FOLDER", `hook ${tableName}+${op}`, {
    countPerSec: hookCounterInSec,
  });

  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LAST_CHANGE_AT_KEY, String(Date.now()));
    }
  } catch {
    // Ignore storage errors
  }

  void requestFolderBackup("debounce");
}

interface GlobalHookRegistry {
  __bayantechHookedDbs?: WeakSet<object>;
  __bayantechHookInstallCount?: number;
  __bayantechFolderSyncInitialized?: boolean;
}

function getHookRegistry(): GlobalHookRegistry {
  return globalThis as unknown as GlobalHookRegistry;
}

export function getHookInstallCount(): number {
  return getHookRegistry().__bayantechHookInstallCount ?? 0;
}

/**
 * Installs synchronous creating/updating/deleting hooks on the specified Dexie
 * data tables, guarded against duplicate installation on the same instance.
 */
export function installFolderBackupHooks(
  db: Dexie,
  dataTableNames: readonly string[],
): void {
  const reg = getHookRegistry();
  if (!reg.__bayantechHookedDbs) {
    reg.__bayantechHookedDbs = new WeakSet();
  }
  if (reg.__bayantechHookedDbs.has(db)) {
    return;
  }
  reg.__bayantechHookedDbs.add(db);

  for (const tableName of dataTableNames) {
    const table = db.table(tableName);
    table.hook("creating", () => {
      recordHookTrigger(tableName, "creating");
    });
    table.hook("updating", () => {
      recordHookTrigger(tableName, "updating");
    });
    table.hook("deleting", () => {
      recordHookTrigger(tableName, "deleting");
    });
  }

  reg.__bayantechHookInstallCount =
    (reg.__bayantechHookInstallCount ?? 0) + 1;
  log("FOLDER", "hooks installed", {
    db: db.name,
    tableCount: dataTableNames.length,
    installCount: reg.__bayantechHookInstallCount,
  });
}

/**
 * One-time browser lifecycle initializer: populates cached folder state,
 * runs startup catch-up if stale, and flushes pending debounced backups on
 * tab hide / pagehide. Guarded against double installation in Strict Mode / HMR.
 */
export function initFolderBackupSync(): void {
  if (typeof window === "undefined") return;
  const reg = getHookRegistry();
  if (reg.__bayantechFolderSyncInitialized) return;
  reg.__bayantechFolderSyncInitialized = true;

  const handleVisibility = () => {
    if (document.visibilityState === "hidden") {
      void flushPendingFolderBackup();
    }
  };
  const handlePageHide = () => {
    void flushPendingFolderBackup();
  };

  document.addEventListener("visibilitychange", handleVisibility);
  window.addEventListener("pagehide", handlePageHide);

  void runStartupCatchUp();
}

export function resetSchedulerStateForTest(): void {
  clearDebounceTimer();
  clearRetryTimer();
  isWriting = false;
  dirtyAfterWrite = false;
  pendingPromise = null;
  snapshot = {
    ok: null,
    lastSuccessAt: null,
    lastFailureAt: null,
    lastFailureReason: null,
  };
}

registerDiag("folder", async () => {
  const folder = await getFolderState();
  const files = await listFolderFiles();
  return {
    state: folder.state,
    name: folder.name ?? null,
    lastSuccess: snapshot.lastSuccessAt
      ? { at: snapshot.lastSuccessAt, reason: snapshot.reason ?? null }
      : null,
    lastFailure: snapshot.lastFailureAt
      ? {
          at: snapshot.lastFailureAt,
          reason: snapshot.lastFailureReason,
          message: snapshot.message ?? null,
        }
      : null,
    hookInstallCount: getHookInstallCount(),
    pendingTimer: debounceTimer !== null,
    folder_backup_delay_ms: getFolderBackupDelayMs(),
    files,
  };
});
