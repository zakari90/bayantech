/* eslint-disable @typescript-eslint/no-explicit-any */
import { log } from "@/freelib/diag";
import {
  type BackupAppId,
  buildBackup,
  resolveCenterBackupFilename,
} from "./backupFormat";
import { type FolderState, folderSettingsDb } from "./folderBackup";

const AUTO_SAVE_FILE_KEY_PREFIX = "autoSaveFile_";

function getAutoSaveKey(app: BackupAppId): string {
  return `${AUTO_SAVE_FILE_KEY_PREFIX}${app}`;
}

export function isAutoSaveFileSupported(): boolean {
  return typeof window !== "undefined" && "showSaveFilePicker" in window;
}

/**
 * Prompts the user to pick a dedicated auto-save JSON file
 * (`[center-name]-autosave-[year].json`), stored separately from the
 * manual Export All Data file handle (`exportFile_*`).
 */
export async function chooseAutoSaveFile(
  app: BackupAppId = "center-free",
): Promise<string> {
  const suggestedName = await resolveCenterBackupFilename(
    app,
    undefined,
    "autosave",
  );
  const handle = await (window as any).showSaveFilePicker({
    id: `center-autosave-${app}`,
    suggestedName,
    types: [
      {
        description: "JSON Backup",
        accept: { "application/json": [".json"] },
      },
    ],
  });
  await folderSettingsDb
    .table("kv")
    .put({ key: getAutoSaveKey(app), handle });
  log("AUTOFILE", "chosen", { app, name: handle.name });
  return handle.name;
}

export async function getAutoSaveFileState(
  app: BackupAppId = "center-free",
): Promise<{ state: FolderState; name?: string }> {
  if (!isAutoSaveFileSupported()) {
    return { state: "unsupported" };
  }
  try {
    const rec = await folderSettingsDb.table("kv").get(getAutoSaveKey(app));
    if (!rec?.handle) {
      return { state: "none" };
    }
    const perm = await rec.handle.queryPermission({ mode: "readwrite" });
    return {
      state: perm === "granted" ? "ready" : "needs-permission",
      name: rec.handle.name,
    };
  } catch {
    return { state: "none" };
  }
}

export async function reauthorizeAutoSaveFile(
  app: BackupAppId = "center-free",
): Promise<boolean> {
  const rec = await folderSettingsDb.table("kv").get(getAutoSaveKey(app));
  if (!rec?.handle) return false;
  const perm = await rec.handle.requestPermission({ mode: "readwrite" });
  const ok = perm === "granted";
  log("AUTOFILE", "reauthorize", { app, ok });
  return ok;
}

export async function disableAutoSaveFile(
  app: BackupAppId = "center-free",
): Promise<void> {
  await folderSettingsDb.table("kv").delete(getAutoSaveKey(app));
  log("AUTOFILE", "disabled", { app });
}

/**
 * Overwrites the stored auto-save file in place if permission is already granted.
 * Never opens a picker or triggers a browser download.
 */
export async function syncAutoSaveFile(
  app: BackupAppId = "center-free",
  prebuiltPayload?: object,
): Promise<{ written: boolean; state: FolderState; name?: string }> {
  const status = await getAutoSaveFileState(app);
  if (status.state !== "ready") {
    return { written: false, state: status.state, name: status.name };
  }

  const rec = await folderSettingsDb.table("kv").get(getAutoSaveKey(app));
  if (!rec?.handle) {
    return { written: false, state: "none" };
  }

  const payload = prebuiltPayload ?? (await buildBackup(app));
  const text = JSON.stringify(payload, null, 2);
  const writable = await rec.handle.createWritable();
  await writable.write(text);
  await writable.close();

  log("AUTOFILE", "written", {
    app,
    name: rec.handle.name,
    bytes: new TextEncoder().encode(text).length,
  });

  return { written: true, state: "ready", name: rec.handle.name };
}
