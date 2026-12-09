"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  CheckCircle2,
  FileJson,
  FolderOpen,
  FolderSync,
  HardDrive,
  Loader2,
  PowerOff,
  RefreshCw,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  chooseAutoSaveFile,
  disableAutoSaveFile,
  getAutoSaveFileState,
  isAutoSaveFileSupported,
  reauthorizeAutoSaveFile,
} from "./autoSaveFile";
import {
  chooseBackupFolder,
  disableFolderBackup,
  type FolderState,
  getFolderState,
  reauthorizeFolder,
} from "./folderBackup";
import {
  getFolderBackupSnapshot,
  initFolderBackupSync,
  requestFolderBackup,
  subscribeFolderBackup,
} from "./folderBackupScheduler";

interface FolderBackupCardProps {
  className?: string;
}

export function FolderBackupCard({ className }: FolderBackupCardProps) {
  const t = useTranslations("folderBackup");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const snap = useSyncExternalStore(
    subscribeFolderBackup,
    getFolderBackupSnapshot,
    getFolderBackupSnapshot,
  );

  const [mounted, setMounted] = useState(false);
  const [folderState, setFolderState] = useState<FolderState>("unsupported");
  const [folderName, setFolderName] = useState<string | undefined>(undefined);
  const [autoFileState, setAutoFileState] = useState<FolderState>("unsupported");
  const [autoFileName, setAutoFileName] = useState<string | undefined>(undefined);
  const [isBusy, setIsBusy] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);

  const refreshState = useCallback(async () => {
    const [folderRes, fileRes] = await Promise.all([
      getFolderState(),
      getAutoSaveFileState("center-free"),
    ]);
    setFolderState(folderRes.state);
    setFolderName(folderRes.name);
    setAutoFileState(fileRes.state);
    setAutoFileName(fileRes.name);
  }, []);

  useEffect(() => {
    setMounted(true);
    initFolderBackupSync();
    void refreshState();
  }, [refreshState]);

  if (!mounted) return null;

  const formatTime = (ts?: number | null) => {
    if (!ts) return t("neverBackedUp");
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(ts));
    } catch {
      return new Date(ts).toLocaleString();
    }
  };

  const handleChooseFolder = async () => {
    setPickerError(null);
    setIsBusy(true);
    try {
      const name = await chooseBackupFolder();
      setFolderName(name);
      setFolderState("ready");
      await requestFolderBackup("manual");
      toast.success(t("folderConnected", { name }));
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setPickerError(t("pickerRestrictedError"));
      toast.error(t("pickerRestrictedError"));
    } finally {
      setIsBusy(false);
      await refreshState();
    }
  };

  const handleChooseAutoFile = async () => {
    setPickerError(null);
    setIsBusy(true);
    try {
      const name = await chooseAutoSaveFile("center-free");
      setAutoFileName(name);
      setAutoFileState("ready");
      await requestFolderBackup("manual");
      toast.success(t("autoFileConnected", { name }));
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setPickerError(t("pickerRestrictedError"));
      toast.error(t("pickerRestrictedError"));
    } finally {
      setIsBusy(false);
      await refreshState();
    }
  };

  const usingAutoFile =
    folderState === "none" &&
    (autoFileState === "ready" || autoFileState === "needs-permission");

  const activeState: FolderState = usingAutoFile ? autoFileState : folderState;
  const activeName = usingAutoFile ? autoFileName : folderName;

  const handleResume = async () => {
    setIsBusy(true);
    try {
      const ok = usingAutoFile
        ? await reauthorizeAutoSaveFile("center-free")
        : await reauthorizeFolder();
      if (ok) {
        await refreshState();
        await requestFolderBackup("manual");
        toast.success(t("resumedSuccess"));
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleBackupNow = async () => {
    setIsBusy(true);
    try {
      await requestFolderBackup("manual");
      await refreshState();
    } finally {
      setIsBusy(false);
    }
  };

  const handleTurnOff = async () => {
    setIsBusy(true);
    try {
      if (usingAutoFile) {
        await disableAutoSaveFile("center-free");
      } else {
        await disableFolderBackup();
      }
      setPickerError(null);
      await refreshState();
      toast.info(t("turnedOff"));
    } finally {
      setIsBusy(false);
    }
  };

  const effectivePermissionNeeded =
    activeState === "needs-permission" ||
    (activeState === "ready" &&
      snap.ok === false &&
      snap.reason === "PERMISSION");

  const effectiveWriteFailed =
    activeState === "ready" &&
    snap.ok === false &&
    snap.reason === "WRITE_FAILED";

  return (
    <div
      className={cn("w-full space-y-1.5", className)}
      dir={isRtl ? "rtl" : "ltr"}
    >
      {activeState === "unsupported" ? (
        <Alert className="border-border/70 bg-muted/40">
          <HardDrive className="h-4 w-4 text-muted-foreground" />
          <AlertTitle className="text-xs sm:text-sm font-semibold">
            {t("title")}
          </AlertTitle>
          <AlertDescription className="text-xs text-muted-foreground">
            {t("unsupported")}
          </AlertDescription>
        </Alert>
      ) : activeState === "none" ? (
        <div className="rounded-lg border border-border/70 bg-card p-3 sm:p-4 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
                <FolderSync className="h-4 w-4 text-primary shrink-0" />
                <span>{t("title")}</span>
              </div>
              <p className="text-xs text-muted-foreground">{t("noneHint")}</p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0 self-start sm:self-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleChooseFolder}
                disabled={isBusy}
                className="gap-1.5 cursor-pointer"
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FolderOpen className="h-3.5 w-3.5" />
                )}
                <span>{t("chooseFolder")}</span>
              </Button>
              {isAutoSaveFileSupported() && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleChooseAutoFile}
                  disabled={isBusy}
                  className="gap-1.5 cursor-pointer"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  <span>{t("chooseAutoFile")}</span>
                </Button>
              )}
            </div>
          </div>
          {pickerError && (
            <Alert variant="destructive" className="py-2">
              <AlertDescription className="text-xs">
                {pickerError}
              </AlertDescription>
            </Alert>
          )}
        </div>
      ) : effectivePermissionNeeded ? (
        <Alert className="border-amber-500/40 bg-amber-50/90 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
            <div>
              <AlertTitle className="text-xs sm:text-sm font-semibold">
                {t("needsPermissionTitle", { name: activeName || "" })}
              </AlertTitle>
              <AlertDescription className="text-xs text-amber-900/90 dark:text-amber-200/90">
                {t("needsPermissionHint")}
              </AlertDescription>
            </div>
            <div className="flex flex-wrap gap-1.5 shrink-0">
              <Button
                type="button"
                size="sm"
                onClick={handleResume}
                disabled={isBusy}
                className="h-8 bg-amber-600 hover:bg-amber-700 text-white gap-1.5 cursor-pointer"
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>{t("resume")}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleTurnOff}
                disabled={isBusy}
                className="h-8 text-xs cursor-pointer"
              >
                {t("turnOff")}
              </Button>
            </div>
          </div>
        </Alert>
      ) : effectiveWriteFailed ? (
        <Alert className="border-red-500/40 bg-red-50/90 text-red-950 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-200">
          <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
            <div>
              <AlertTitle className="text-xs sm:text-sm font-semibold">
                {t("writeFailedTitle")}
              </AlertTitle>
              <AlertDescription className="text-xs text-red-900/90 dark:text-red-200/90">
                {t("writeFailed")}
              </AlertDescription>
            </div>
            <div className="flex flex-wrap gap-1.5 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={handleBackupNow}
                disabled={isBusy}
                className="h-8 gap-1.5 cursor-pointer"
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>{t("tryAgain")}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleChooseFolder}
                disabled={isBusy}
                className="h-8 text-xs cursor-pointer"
              >
                {t("changeFolder")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleTurnOff}
                disabled={isBusy}
                className="h-8 text-xs cursor-pointer"
              >
                {t("turnOff")}
              </Button>
            </div>
          </div>
        </Alert>
      ) : (
        <Alert className="border-emerald-500/40 bg-emerald-50/80 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
            <div>
              <AlertTitle className="text-xs sm:text-sm font-semibold">
                {t("readyStatus", {
                  name: activeName || "",
                  time: formatTime(snap.lastSuccessAt),
                })}
              </AlertTitle>
              {pickerError && (
                <AlertDescription className="text-xs text-destructive mt-1">
                  {pickerError}
                </AlertDescription>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleBackupNow}
                disabled={isBusy}
                className="h-8 gap-1.5 cursor-pointer border-emerald-600/40"
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FolderSync className="h-3.5 w-3.5" />
                )}
                <span>{t("backupNow")}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={usingAutoFile ? handleChooseAutoFile : handleChooseFolder}
                disabled={isBusy}
                className="h-8 text-xs cursor-pointer"
              >
                {t("changeFolder")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleTurnOff}
                disabled={isBusy}
                className="h-8 text-xs gap-1 cursor-pointer"
              >
                <PowerOff className="h-3 w-3" />
                <span>{t("turnOff")}</span>
              </Button>
            </div>
          </div>
        </Alert>
      )}
      <p className="text-[11px] text-muted-foreground px-1">
        {t("privacyNote")}
      </p>
    </div>
  );
}
