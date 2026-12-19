/* eslint-disable @typescript-eslint/no-explicit-any */
import Dexie from "dexie";
import { log } from "@/freelib/diag";

const settingsDb = new Dexie("BackupSettingsDB");
settingsDb.version(1).stores({ kv: "key" });
const HANDLE_KEY = "backupDir";

export type FolderState =
  | "unsupported"
  | "none"
  | "needs-permission"
  | "ready";

let cachedReady: boolean | null = null;

export function isFolderReadyCached(): boolean {
  return cachedReady === true;
}

export function setFolderReadyCache(ready: boolean | null): void {
  cachedReady = ready;
}

export const isFolderBackupSupported = () =>
  typeof window !== "undefined" && "showDirectoryPicker" in window;

export async function chooseBackupFolder(): Promise<string> {
  const handle = await (window as any).showDirectoryPicker({
    id: "center-backup",
    mode: "readwrite",
  });
  await settingsDb.table("kv").put({ key: HANDLE_KEY, handle });
  cachedReady = true;
  log("FOLDER", "chosen", { name: handle.name });
  return handle.name;
}

export async function getFolderState(): Promise<{
  state: FolderState;
  name?: string;
}> {
  if (!isFolderBackupSupported()) {
    cachedReady = false;
    return { state: "unsupported" };
  }
  const rec = await settingsDb.table("kv").get(HANDLE_KEY);
  if (!rec) {
    cachedReady = false;
    return { state: "none" };
  }
  try {
    const perm = await rec.handle.queryPermission({ mode: "readwrite" });
    cachedReady = perm === "granted";
    log("FOLDER", "state", { permission: perm, name: rec.handle.name });
    return {
      state: perm === "granted" ? "ready" : "needs-permission",
      name: rec.handle.name,
    };
  } catch {
    cachedReady = false;
    return { state: "none" };
  }
}

export async function reauthorizeFolder(): Promise<boolean> {
  const rec = await settingsDb.table("kv").get(HANDLE_KEY);
  if (!rec) {
    cachedReady = false;
    return false;
  }
  const ok =
    (await rec.handle.requestPermission({ mode: "readwrite" })) === "granted";
  cachedReady = ok;
  log("FOLDER", "reauthorize", { ok });
  return ok;
}

export async function disableFolderBackup(): Promise<void> {
  await settingsDb.table("kv").delete(HANDLE_KEY);
  cachedReady = false;
  log("FOLDER", "disabled");
}

export async function writeVerified(
  dir: any,
  name: string,
  text: string,
): Promise<void> {
  const t0 =
    typeof performance !== "undefined" ? performance.now() : Date.now();
  const bytes = new TextEncoder().encode(text).length;
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(text);
  await w.close();
  const size = (await fh.getFile()).size;
  const verified = size === bytes;
  const elapsed =
    typeof performance !== "undefined"
      ? Math.round(performance.now() - t0)
      : Date.now() - t0;
  log("FOLDER", "file-written", {
    name,
    bytes,
    size,
    verified,
    ms: elapsed,
  });
  if (!verified) throw new Error("size mismatch");
}

export async function prune(
  dir: any,
  prefix: string,
  keep: number,
): Promise<void> {
  const names: string[] = [];
  for await (const e of dir.values()) {
    if (e.kind === "file" && e.name.startsWith(prefix)) names.push(e.name);
  }
  names.sort();
  const remove = names.slice(0, Math.max(0, names.length - keep));
  for (const n of remove) await dir.removeEntry(n);
  log("FOLDER", "prune", {
    prefix,
    found: names.length,
    removed: remove.length,
  });
}

/**
 * Distinct file prefixes so center data and schedule data never share a
 * filename when backed up into the same folder.
 */
export function getFolderBackupPrefix(app: string = "center-free"): string {
  return app === "center-schedule" ? "center-schedule-backup" : "center-backup";
}

const VERSION_GAP_MS = 30 * 60 * 1000;
const lastVersionAtByApp = new Map<string, number>();

export function resetFolderVersionTimer(): void {
  lastVersionAtByApp.clear();
}

export async function writeFolderBackup(
  payload: object,
  app?: string,
): Promise<void> {
  const rec = await settingsDb.table("kv").get(HANDLE_KEY);
  if (!rec) throw new Error("NO_FOLDER");
  const dir = rec.handle;
  if ((await dir.queryPermission({ mode: "readwrite" })) !== "granted") {
    cachedReady = false;
    throw new Error("PERMISSION");
  }
  cachedReady = true;
  const appId =
    app || (payload as { app?: string }).app || "center-free";
  const prefix = getFolderBackupPrefix(appId);
  const text = JSON.stringify(payload);
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  await writeVerified(dir, `${prefix}-latest.json`, text);
  await writeVerified(dir, `${prefix}-daily-${day}.json`, text);
  await prune(dir, `${prefix}-daily-`, 30);
  const lastVersionAt = lastVersionAtByApp.get(appId) ?? 0;
  if (Date.now() - lastVersionAt > VERSION_GAP_MS) {
    await writeVerified(dir, `${prefix}-v-${stamp}.json`, text);
    await prune(dir, `${prefix}-v-`, 20);
    lastVersionAtByApp.set(appId, Date.now());
  }
}

export async function listFolderFiles(): Promise<
  { name: string; size: number; modified: string }[]
> {
  if (!isFolderBackupSupported()) return [];
  const rec = await settingsDb.table("kv").get(HANDLE_KEY);
  if (!rec) return [];
  try {
    if ((await rec.handle.queryPermission({ mode: "readwrite" })) !== "granted") {
      return [];
    }
    const out: { name: string; size: number; modified: string }[] = [];
    for await (const e of rec.handle.values()) {
      if (e.kind === "file") {
        const f = await e.getFile();
        out.push({
          name: e.name,
          size: f.size,
          modified: new Date(f.lastModified).toISOString(),
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export { settingsDb as folderSettingsDb, HANDLE_KEY as FOLDER_HANDLE_KEY };
