"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, X } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ensurePersistentStorage, type PersistStatus } from "./persist";

const STATUS_STORAGE_KEY = "storage_persist_status";
const DISMISSED_UNTIL_KEY = "storage_persist_dismissed_until";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

interface PersistStorageGuardProps {
  className?: string;
}

export function PersistStorageGuard({ className }: PersistStorageGuardProps) {
  const t = useTranslations("storagePersist");
  const locale = useLocale();
  const isRtl = locale === "ar";

  const [status, setStatus] = useState<PersistStatus | null>(null);
  const [isDismissed, setIsDismissed] = useState<boolean>(true);
  const hasRequestedRef = useRef(false);

  useEffect(() => {
    let dismissed = false;
    try {
      const rawDismissedUntil = window.localStorage.getItem(DISMISSED_UNTIL_KEY);
      const dismissedUntil = rawDismissedUntil ? Number(rawDismissedUntil) : 0;
      dismissed = Number.isFinite(dismissedUntil) && dismissedUntil > Date.now();
    } catch {
      dismissed = false;
    }
    setIsDismissed(dismissed);

    if (hasRequestedRef.current) return;
    hasRequestedRef.current = true;

    let isMounted = true;
    ensurePersistentStorage().then((nextStatus) => {
      try {
        window.localStorage.setItem(STATUS_STORAGE_KEY, nextStatus);
      } catch {
        // Ignore storage errors in restricted browsing modes
      }
      if (isMounted) {
        setStatus(nextStatus);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  if (
    status === null ||
    status === "persisted" ||
    status === "granted" ||
    isDismissed
  ) {
    return null;
  }

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(
        DISMISSED_UNTIL_KEY,
        String(Date.now() + SEVEN_DAYS_MS),
      );
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
    setIsDismissed(true);
  };

  return (
    <div className={cn("w-full", className)} dir={isRtl ? "rtl" : "ltr"}>
      <Alert className="relative pe-10 border-amber-500/40 bg-amber-50/90 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
        <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
        <AlertTitle className="text-xs sm:text-sm font-semibold">
          {t("title")}
        </AlertTitle>
        <AlertDescription className="text-xs text-amber-900/90 dark:text-amber-200/90">
          {t("warning")}
        </AlertDescription>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleDismiss}
          aria-label={t("dismiss")}
          title={t("dismiss")}
          className="absolute end-2 top-2 h-7 w-7 text-amber-800 hover:bg-amber-500/15 hover:text-amber-950 dark:text-amber-300 dark:hover:text-amber-100 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </Alert>
    </div>
  );
}
