"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { History, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ChangeLogEntry } from "@/freelib/dexie/dbSchema";
import { getHistory } from "@/freelib/dexie/changeLog";

interface EntityHistoryDialogProps {
  table: "students" | "teachers" | "receipts" | "subjects";
  recordId: string;
  label?: string;
  trigger?: React.ReactNode;
}

function formatAuditValue(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

export function EntityHistoryDialog({
  table,
  recordId,
  label,
  trigger,
}: EntityHistoryDialogProps) {
  const t = useTranslations("auditHistory");
  const locale = useLocale();
  const dir = locale === "ar" ? "rtl" : "ltr";

  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<ChangeLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    try {
      const rows = await getHistory(table, recordId);
      setEntries(rows);
    } finally {
      setIsLoading(false);
    }
  }, [table, recordId]);

  useEffect(() => {
    if (open && recordId) {
      loadHistory();
    }
  }, [open, recordId, loadHistory]);

  const formatDateTime = (ts: number) => {
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(ts));
    } catch {
      return new Date(ts).toLocaleString();
    }
  };

  const renderChanges = (entry: ChangeLogEntry) => {
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(entry.changes);
    } catch {
      return (
        <p className="text-xs text-muted-foreground break-all">
          {entry.changes}
        </p>
      );
    }

    if (!parsed || typeof parsed !== "object") {
      return null;
    }

    if (entry.op === "update") {
      const items = Object.entries(parsed);
      if (items.length === 0) {
        return (
          <p className="text-xs text-muted-foreground">{t("noFieldChanges")}</p>
        );
      }
      return (
        <div className="space-y-1 mt-1.5">
          {items.map(([field, pair]) => {
            const [oldVal, newVal] = Array.isArray(pair) ? pair : [null, pair];
            return (
              <div
                key={field}
                className="text-xs flex flex-wrap items-center gap-1.5"
              >
                <span className="font-medium text-foreground">{field}:</span>
                <span className="line-through text-muted-foreground">
                  {formatAuditValue(oldVal)}
                </span>
                <span>→</span>
                <span className="font-medium text-foreground">
                  {formatAuditValue(newVal)}
                </span>
              </div>
            );
          })}
        </div>
      );
    }

    if (entry.op === "delete" || entry.op === "void") {
      const reason = (parsed as { reason?: unknown }).reason;
      return (
        <p className="text-xs text-muted-foreground mt-1">
          {t("reason")}: {formatAuditValue(reason)}
        </p>
      );
    }

    if (entry.op === "create") {
      const summaryKeys = Object.entries(parsed)
        .filter(([k]) => !["id", "createdAt", "updatedAt"].includes(k))
        .slice(0, 6);
      return (
        <div className="space-y-0.5 mt-1.5">
          {summaryKeys.map(([field, val]) => (
            <div key={field} className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{field}:</span>{" "}
              {formatAuditValue(val)}
            </div>
          ))}
        </div>
      );
    }

    return null;
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5 cursor-pointer"
          >
            <History className="h-3.5 w-3.5" />
            <span>{t("historyButton")}</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        dir={dir}
        className="w-[95vw] max-w-[560px] max-h-[85vh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4" />
            <span>{t("title")}</span>
          </DialogTitle>
          <DialogDescription>{label || recordId}</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            {t("empty")}
          </p>
        ) : (
          <div className="space-y-3">
            {entries.map((entry, idx) => (
              <div
                key={entry.id ?? `${entry.at}-${idx}`}
                className="rounded-lg border p-3 bg-muted/20"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="outline">{t(`ops.${entry.op}`)}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(entry.at)}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {t("actor")}: {entry.actor || "local"}
                </p>
                {renderChanges(entry)}
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
