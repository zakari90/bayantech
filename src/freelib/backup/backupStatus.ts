import { log } from "@/freelib/diag";

const KEY = "autosave_last_run"; // reuse the existing key
const SOURCE_KEY = "autosave_last_source";
const FIRST_SEEN_KEY = "backup_first_seen";
export const BACKUP_DONE_EVENT = "freelib:backup-done";
export const OVERDUE_DAYS = 7;

export function getLastBackupAt(): number | null {
  if (typeof localStorage === "undefined") return null;
  const v = localStorage.getItem(KEY);
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

export function markBackupDone(source: string = "manual"): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(KEY, String(Date.now()));
  localStorage.setItem(SOURCE_KEY, source);
  log("BACKUP", "markBackupDone", { source });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(BACKUP_DONE_EVENT));
  }
}

export function markFirstSeenIfNeeded(): void {
  if (typeof localStorage === "undefined") return;
  if (!localStorage.getItem(FIRST_SEEN_KEY)) {
    localStorage.setItem(FIRST_SEEN_KEY, String(Date.now()));
  }
}

export type BackupState = "ok" | "overdue" | "never";

export function getBackupState(now = Date.now()): {
  state: BackupState;
  lastAt: number | null;
  daysSince: number | null;
} {
  const lastAt = getLastBackupAt();
  if (lastAt) {
    const daysSince = Math.floor((now - lastAt) / 86_400_000);
    return { state: daysSince >= OVERDUE_DAYS ? "overdue" : "ok", lastAt, daysSince };
  }
  const rawFirst = typeof localStorage !== "undefined" ? localStorage.getItem(FIRST_SEEN_KEY) : null;
  const first = Number(rawFirst || now);
  const daysSinceFirst = Math.floor((now - first) / 86_400_000);
  // "never" only after 1 day of use, so brand-new users are not nagged instantly
  return { state: daysSinceFirst >= 1 ? "never" : "ok", lastAt: null, daysSince: null };
}
