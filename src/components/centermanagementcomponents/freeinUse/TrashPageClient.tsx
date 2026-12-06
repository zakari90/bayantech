"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import PageHeader from "@/components/centermanagementcomponents/freeinUse/page-header";
import {
  listDeleted,
  purgeDeleted,
  restore,
} from "@/freelib/dexie/softDelete";
import { toast } from "sonner";

type TrashTableKey =
  | "students"
  | "teachers"
  | "subjects"
  | "schedules"
  | "timetables"
  | "sessions"
  | "records";

const TRASH_TABLES: TrashTableKey[] = [
  "students",
  "teachers",
  "subjects",
  "schedules",
  "timetables",
  "sessions",
  "records",
];

interface DeletedRow {
  id: string;
  name?: string;
  grade?: string;
  day?: string;
  startTime?: string;
  institution?: string;
  deletedAt?: number;
  deletedReason?: string;
}

export default function TrashPageClient() {
  const t = useTranslations("trashPage");
  const locale = useLocale();
  const dir = locale === "ar" ? "rtl" : "ltr";

  const [activeTab, setActiveTab] = useState<TrashTableKey>("students");
  const [rowsByTable, setRowsByTable] = useState<
    Record<TrashTableKey, DeletedRow[]>
  >({
    students: [],
    teachers: [],
    subjects: [],
    schedules: [],
    timetables: [],
    sessions: [],
    records: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [purgeTarget, setPurgeTarget] = useState<{
    table: TrashTableKey;
    row: DeletedRow;
  } | null>(null);
  const [confirmWord, setConfirmWord] = useState("");

  const loadTrash = useCallback(async () => {
    setIsLoading(true);
    try {
      const results = await Promise.all(
        TRASH_TABLES.map(async (table) => {
          try {
            const rows = await listDeleted<DeletedRow>(table);
            return [table, rows] as const;
          } catch {
            return [table, [] as DeletedRow[]] as const;
          }
        }),
      );

      const next: Record<TrashTableKey, DeletedRow[]> = {
        students: [],
        teachers: [],
        subjects: [],
        schedules: [],
        timetables: [],
        sessions: [],
        records: [],
      };
      for (const [table, rows] of results) {
        next[table] = rows;
      }
      setRowsByTable(next);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrash();
  }, [loadTrash]);

  const formatDeletedDate = (ts?: number) => {
    if (!ts) return "—";
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(ts));
    } catch {
      return new Date(ts).toLocaleString();
    }
  };

  const getRowLabel = (row: DeletedRow) => {
    if (row.name) return row.grade ? `${row.name} (${row.grade})` : row.name;
    if (row.institution) return row.institution;
    if (row.day && row.startTime) return `${row.day} ${row.startTime}`;
    return row.id;
  };

  const handleRestore = async (table: TrashTableKey, id: string) => {
    setBusyId(id);
    try {
      await restore(table, id);
      toast.success(t("restoreSuccess"));
      await loadTrash();
    } catch (error) {
      console.error("Failed to restore record:", error);
      toast.error(t("restoreError"));
    } finally {
      setBusyId(null);
    }
  };

  const requiredKeyword = t("deleteKeyword");
  const isConfirmMatch =
    confirmWord.trim() === requiredKeyword ||
    confirmWord.trim().toUpperCase() === "DELETE";

  const handlePurge = async () => {
    if (!purgeTarget || !isConfirmMatch) return;
    setBusyId(purgeTarget.row.id);
    try {
      await purgeDeleted(purgeTarget.table, purgeTarget.row.id);
      toast.success(t("purgeSuccess"));
      setPurgeTarget(null);
      setConfirmWord("");
      await loadTrash();
    } catch (error) {
      console.error("Failed to purge record:", error);
      toast.error(t("purgeError"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6" dir={dir}>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as TrashTableKey)}
      >
        <TabsList className="flex flex-wrap h-auto gap-1">
          {TRASH_TABLES.map((table) => (
            <TabsTrigger
              key={table}
              value={table}
              className="gap-1.5 cursor-pointer"
            >
              <span>{t(`tables.${table}`)}</span>
              <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                {rowsByTable[table].length}
              </Badge>
            </TabsTrigger>
          ))}
        </TabsList>

        {TRASH_TABLES.map((table) => (
          <TabsContent key={table} value={table} className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t(`tables.${table}`)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : rowsByTable[table].length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    {t("empty")}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {rowsByTable[table].map((row) => (
                      <div
                        key={row.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border p-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="font-medium truncate">
                            {getRowLabel(row)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t("deletedOn")}: {formatDeletedDate(row.deletedAt)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t("reason")}: {row.deletedReason || "—"}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2 shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busyId === row.id}
                            onClick={() => handleRestore(table, row.id)}
                            className="gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>{t("restore")}</span>
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={busyId === row.id}
                            onClick={() => {
                              setConfirmWord("");
                              setPurgeTarget({ table, row });
                            }}
                            className="gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{t("deletePermanently")}</span>
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>

      <AlertDialog
        open={!!purgeTarget}
        onOpenChange={(open) => {
          if (!open) {
            setPurgeTarget(null);
            setConfirmWord("");
          }
        }}
      >
        <AlertDialogContent dir={dir}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("purgeTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("purgeDescription", { word: requiredKeyword })}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <Input
            value={confirmWord}
            onChange={(e) => setConfirmWord(e.target.value)}
            placeholder={requiredKeyword}
            autoComplete="off"
          />

          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={!isConfirmMatch || busyId === purgeTarget?.row.id}
              onClick={handlePurge}
            >
              {t("deletePermanently")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
