"use client";

import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, HardDrive } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { BackupReminderBanner } from "./BackupReminderBanner";
import { FolderBackupCard } from "./FolderBackupCard";
import { useBackupReminder } from "./useBackupReminder";

interface BackupStatusDropdownProps {
  runExport: () => Promise<boolean | void> | void;
  hideQuietBackupButton?: boolean;
  className?: string;
}

/**
 * Compact header trigger that collapses the manual backup reminder and the
 * automatic folder backup card into a single dropdown.
 */
export function BackupStatusDropdown({
  runExport,
  hideQuietBackupButton = false,
  className,
}: BackupStatusDropdownProps) {
  const t = useTranslations("backupReminder");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const { state } = useBackupReminder(runExport);

  return (
    <DropdownMenu dir={isRtl ? "rtl" : "ltr"}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "gap-1.5 rounded-full cursor-pointer",
            state === "overdue" &&
              "border-amber-500/50 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300",
            state === "never" &&
              "border-red-500/50 bg-red-500/10 text-red-700 hover:bg-red-500/20 dark:text-red-300",
            className,
          )}
        >
          <span className="relative flex h-4 w-4 items-center justify-center">
            <HardDrive className="h-4 w-4" />
            <span
              className={cn(
                "absolute -end-0.5 -top-0.5 h-2 w-2 rounded-full ring-2 ring-background",
                state === "ok" && "bg-emerald-500",
                state === "overdue" && "bg-amber-500",
                state === "never" && "bg-red-500",
              )}
            />
          </span>
          <span className="hidden sm:inline text-xs font-semibold">
            {t("menuLabel")}
          </span>
          <ChevronDown className="h-3.5 w-3.5 opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={isRtl ? "start" : "end"}
        sideOffset={8}
        className="w-[min(94vw,760px)] p-3 space-y-4"
      >
        <BackupReminderBanner
          runExport={runExport}
          hideQuietBackupButton={hideQuietBackupButton}
        />
        <FolderBackupCard />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
