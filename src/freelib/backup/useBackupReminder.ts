"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BACKUP_DONE_EVENT,
  getBackupState,
  markBackupDone,
  markFirstSeenIfNeeded,
  type BackupState,
} from "./backupStatus";

const RECOMPUTE_INTERVAL_MS = 60 * 60 * 1000;

export interface BackupReminderResult {
  state: BackupState;
  lastAt: number | null;
  daysSince: number | null;
  backupNow: () => Promise<boolean | void>;
}

export function useBackupReminder(
  runExport: () => Promise<boolean | void> | void,
): BackupReminderResult {
  const runExportRef = useRef(runExport);

  useEffect(() => {
    runExportRef.current = runExport;
  }, [runExport]);

  const [status, setStatus] = useState<{
    state: BackupState;
    lastAt: number | null;
    daysSince: number | null;
  }>({
    state: "ok",
    lastAt: null,
    daysSince: null,
  });

  const recompute = useCallback(() => {
    setStatus(getBackupState());
  }, []);

  useEffect(() => {
    markFirstSeenIfNeeded();
    recompute();

    const intervalId = window.setInterval(recompute, RECOMPUTE_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        recompute();
      }
    };

    const handleFocus = () => {
      recompute();
    };

    const handleBackupDone = () => {
      recompute();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener(BACKUP_DONE_EVENT, handleBackupDone);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener(BACKUP_DONE_EVENT, handleBackupDone);
    };
  }, [recompute]);

  const backupNow = useCallback(async (): Promise<boolean> => {
    const exported = await runExportRef.current();
    if (exported === false) return false;
    markBackupDone();
    recompute();
    return true;
  }, [recompute]);

  return {
    state: status.state,
    lastAt: status.lastAt,
    daysSince: status.daysSince,
    backupNow,
  };
}
