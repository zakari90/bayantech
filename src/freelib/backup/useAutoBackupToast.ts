"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  getFolderBackupSnapshot,
  subscribeFolderBackup,
} from "./folderBackupScheduler";

/**
 * Shows a toast notification whenever a debounced/automatic backup
 * successfully writes to a local file or backup folder.
 */
export function useAutoBackupToast(): void {
  const t = useTranslations("folderBackup");
  const lastToastedAtRef = useRef<number | null>(
    getFolderBackupSnapshot().at ?? null,
  );

  useEffect(() => {
    const checkAndNotify = () => {
      const snap = getFolderBackupSnapshot();
      if (
        snap.ok === true &&
        snap.at &&
        snap.targetName &&
        snap.at !== lastToastedAtRef.current
      ) {
        lastToastedAtRef.current = snap.at;
        toast.success(t("autoSavedToast", { filename: snap.targetName }));
      }
    };

    const unsubscribe = subscribeFolderBackup(checkAndNotify);
    return unsubscribe;
  }, [t]);
}
