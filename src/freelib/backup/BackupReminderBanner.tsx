"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  ShieldAlert,
  X,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { OVERDUE_DAYS } from "./backupStatus";
import { useBackupReminder } from "./useBackupReminder";

const OVERDUE_DISMISSED_UNTIL_KEY = "backup_reminder_overdue_dismissed_until";
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

interface BackupReminderBannerProps {
  runExport: () => Promise<boolean | void> | void;
  hideQuietBackupButton?: boolean;
  className?: string;
}

export function BackupReminderBanner({
  runExport,
  hideQuietBackupButton = false,
  className,
}: BackupReminderBannerProps) {
  const t = useTranslations("backupReminder");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const { state, lastAt, daysSince, backupNow } = useBackupReminder(runExport);

  const [mounted, setMounted] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [justBackedUp, setJustBackedUp] = useState(false);
  const [isOverdueDismissed, setIsOverdueDismissed] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const raw = window.localStorage.getItem(OVERDUE_DISMISSED_UNTIL_KEY);
      const until = raw ? Number(raw) : 0;
      setIsOverdueDismissed(Number.isFinite(until) && until > Date.now());
    } catch {
      setIsOverdueDismissed(false);
    }
  }, []);

  if (!mounted) {
    return null;
  }

  const formatLocalizedDate = (timestamp: number) => {
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(timestamp));
    } catch {
      return new Date(timestamp).toLocaleDateString();
    }
  };

  const handleBackupNow = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setJustBackedUp(false);
    try {
      const exported = await backupNow();
      if (exported === false) return;
      setIsOverdueDismissed(false);
      setJustBackedUp(true);
      toast.success(t("backupSuccess"));
    } catch (error) {
      console.error("Backup export failed:", error);
      toast.error(t("backupError"));
    } finally {
      setIsExporting(false);
    }
  };

  const handleDismissOverdue = () => {
    try {
      window.localStorage.setItem(
        OVERDUE_DISMISSED_UNTIL_KEY,
        String(Date.now() + TWENTY_FOUR_HOURS_MS),
      );
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
    setIsOverdueDismissed(true);
  };

  const showQuietOk = state === "ok" || (state === "overdue" && isOverdueDismissed);

  return (
    <div className={cn("w-full space-y-1.5", className)} dir={isRtl ? "rtl" : "ltr"}>
      {showQuietOk ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            {justBackedUp ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Clock className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>
              {lastAt
                ? t("lastBackup", { date: formatLocalizedDate(lastAt) })
                : t("noBackupYet")}
            </span>
            {justBackedUp && (
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                — {t("backupSuccess")}
              </span>
            )}
          </div>
          {!hideQuietBackupButton && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleBackupNow}
              disabled={isExporting}
              className="h-7 px-2.5 text-xs gap-1.5 cursor-pointer"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{isExporting ? t("backingUp") : t("backupNow")}</span>
            </Button>
          )}
        </div>
      ) : state === "overdue" ? (
        <Alert className="relative pe-10 border-amber-500/40 bg-amber-50/90 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 w-full">
            <div>
              <AlertTitle className="text-xs sm:text-sm font-semibold">
                {t("overdueTitle")}
              </AlertTitle>
              <AlertDescription className="text-xs text-amber-900/90 dark:text-amber-200/90">
                {t("overdue", { days: daysSince ?? OVERDUE_DAYS })}
              </AlertDescription>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleBackupNow}
              disabled={isExporting}
              className="h-8 shrink-0 bg-amber-600 hover:bg-amber-700 text-white gap-1.5 cursor-pointer self-start sm:self-center"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{isExporting ? t("backingUp") : t("backupNow")}</span>
            </Button>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleDismissOverdue}
            aria-label={t("dismiss")}
            title={t("dismiss")}
            className="absolute end-2 top-2 h-7 w-7 text-amber-800 hover:bg-amber-500/15 hover:text-amber-950 dark:text-amber-300 dark:hover:text-amber-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </Alert>
      ) : (
        <Alert className="border-red-500/40 bg-red-50/90 text-red-950 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-200">
          <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" />
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 w-full">
            <div>
              <AlertTitle className="text-xs sm:text-sm font-semibold">
                {t("neverTitle")}
              </AlertTitle>
              <AlertDescription className="text-xs text-red-900/90 dark:text-red-200/90">
                {t("never")}
              </AlertDescription>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleBackupNow}
              disabled={isExporting}
              className="h-8 shrink-0 bg-red-600 hover:bg-red-700 text-white gap-1.5 cursor-pointer self-start sm:self-center"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{isExporting ? t("backingUp") : t("backupNow")}</span>
            </Button>
          </div>
        </Alert>
      )}
      <p className="text-[11px] text-muted-foreground px-1">
        {t("tip")}
      </p>
    </div>
  );
}
