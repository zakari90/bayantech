"use client";

import { AlertTriangle, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { ensurePersistentStorage, type PersistStatus } from "./persist";

const STATUS_KEY = "storage_persist_status";
const DISMISSED_AT_KEY = "storage_persist_dismissed_at";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export default function PersistStorageGuard() {
  const locale = useLocale();
  const isRtl = locale === "ar";
  const t = useTranslations("storagePersist");

  const [status, setStatus] = useState<PersistStatus | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;

    try {
      const dismissedAtRaw = window.localStorage.getItem(DISMISSED_AT_KEY);
      if (dismissedAtRaw) {
        const dismissedAt = Number(dismissedAtRaw);
        if (Number.isFinite(dismissedAt) && Date.now() - dismissedAt < SEVEN_DAYS_MS) {
          setDismissed(true);
        } else {
          window.localStorage.removeItem(DISMISSED_AT_KEY);
        }
      }
    } catch {
      // Ignore storage errors in restricted browsing modes
    }

    ensurePersistentStorage().then((result) => {
      if (!active) return;
      setStatus(result);
      try {
        window.localStorage.setItem(STATUS_KEY, result);
      } catch {
        // Ignore storage errors
      }
    });

    return () => {
      active = false;
    };
  }, []);

  if (dismissed || !status || status === "persisted" || status === "granted") {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_AT_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      role="status"
      className="mx-auto my-2 w-full max-w-5xl px-3 sm:px-6"
    >
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
        <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
        <p className="flex-1 leading-relaxed">{t("warning")}</p>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={t("dismiss")}
          className="rounded-md p-1 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300 transition-colors cursor-pointer shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
