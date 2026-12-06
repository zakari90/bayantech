"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  GenericDataTable,
  GenericDataTableModal,
  ColumnDef,
} from "@/components/ui/generic-data-table";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import {
  Database,
  Users,
  GraduationCap,
  BookOpen,
  Receipt,
  Calendar,
  Building2,
  Download,
  Upload,
  Sparkles,
  History,
} from "lucide-react";
import { getDb } from "@/freelib/dexie/dbSchema";
import { useAuth } from "@/freelib/context/freeauthContext";
import { hasRealCenterData, seedCenterDemoData } from "@/freelib/seedDemoData";
import type {
  User,
  Teacher,
  Student,
  Subject,
  Receipt as ReceiptType,
  Schedule,
  Center,
  TeacherSubject,
  StudentSubject,
} from "@/freelib/dexie/dbSchema";
import { useLocale, useTranslations } from "next-intl";
import PageHeader from "./page-header";
import { toast } from "sonner";
import { useAutoBackup } from "@/hooks/useAutoBackup";
import { performFreeAutoBackup, performFreeDatabaseExport } from "@/utils/backupUtils";
import { BackupReminderBanner } from "@/freelib/backup/BackupReminderBanner";
import { FolderBackupCard } from "@/freelib/backup/FolderBackupCard";
import { markBackupDone } from "@/freelib/backup/backupStatus";
import { isActive } from "@/freelib/dexie/softDelete";
import { SafeImportDialog } from "@/freelib/backup/SafeImportDialog";
import {
  analyzeBackup,
  type BackupAnalysisResult,
  type ImportExecutionResult,
  undoLastImport,
} from "@/freelib/backup/importBackup";
import { useTranslations as useNextIntlTranslations } from "next-intl";




// Helper to format timestamps into human-friendly dates
function formatDate(value: number | string | undefined | null): string {
  if (!value) return "-";
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  if (isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Tables to hide from the grid
const HIDDEN_TABLES = new Set<string>(["schedules"]);

// Tables to exclude from export/import (admin-sensitive data)
const EXCLUDED_TABLES = new Set(["users", "localAuthUsers", "syncMeta"]);

export function AllTablesViewer() {
  const t = useTranslations("AllTablesViewer");
  const locale = useLocale();
  const direction = locale === "ar" ? "rtl" : "ltr";
  const { login } = useAuth();

  // Table configurations for all entities
  const TABLE_CONFIGS = {
    users: {
      name: t("tables.users"),
      icon: Users,
      color: "bg-blue-500/10",
      iconColor: "text-blue-500",
      columns: [
        { key: "id", header: t("columns.id"), sortable: true },
        {
          key: "name",
          header: t("columns.name"),
          sortable: true,
          filterable: true,
        },
        {
          key: "email",
          header: t("columns.email"),
          sortable: true,
          filterable: true,
        },
        {
          key: "password",
          header: t("columns.password"),
          render: () => "••••••••",
        },
        { key: "dataEpoch", header: t("columns.dataEpoch"), sortable: true },
        {
          key: "role",
          header: t("columns.role"),
          sortable: true,
          render: (value: string) => (
            <Badge variant={value === "ADMIN" ? "default" : "secondary"}>
              {value}
            </Badge>
          ),
        },
        {
          key: "createdAt",
          header: t("columns.created"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
        {
          key: "updatedAt",
          header: t("columns.updatedAt"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
      ] as ColumnDef<User>[],
      fetchData: async () => (await getDb().users.toArray()).filter(isActive),
    },

    teachers: {
      name: t("tables.teachers"),
      icon: GraduationCap,
      color: "bg-green-500/10",
      iconColor: "text-green-500",
      columns: [
        { key: "id", header: t("columns.id"), sortable: true },
        {
          key: "name",
          header: t("columns.name"),
          sortable: true,
          filterable: true,
        },
        { key: "email", header: t("columns.email"), sortable: true },
        { key: "phone", header: t("columns.phone") },
        { key: "address", header: t("columns.address") },
        {
          key: "weeklySchedule",
          header: t("columns.weeklySchedule"),
          render: (value: any) => (value ? JSON.stringify(value) : "-"),
        },
        { key: "adminId", header: t("columns.adminId") },
        {
          key: "createdAt",
          header: t("columns.created"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
        {
          key: "updatedAt",
          header: t("columns.updatedAt"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
      ] as ColumnDef<Teacher>[],
      fetchData: async () => (await getDb().teachers.toArray()).filter(isActive),
    },

    students: {
      name: t("tables.students"),
      icon: Users,
      color: "bg-purple-500/10",
      iconColor: "text-purple-500",
      columns: [
        { key: "id", header: t("columns.id"), sortable: true },
        {
          key: "name",
          header: t("columns.name"),
          sortable: true,
          filterable: true,
        },
        { key: "email", header: t("columns.email"), sortable: true },
        { key: "phone", header: t("columns.phone") },
        { key: "grade", header: t("columns.grade"), sortable: true },
        { key: "parentName", header: t("columns.parent"), sortable: true },
        { key: "parentPhone", header: t("columns.phone") },
        { key: "parentEmail", header: t("columns.email") },

        { key: "adminId", header: t("columns.adminId") },
        {
          key: "createdAt",
          header: t("columns.created"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
        {
          key: "updatedAt",
          header: t("columns.updatedAt"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
      ] as ColumnDef<Student>[],
      fetchData: async () => (await getDb().students.toArray()).filter(isActive),
    },

    subjects: {
      name: t("tables.subjects"),
      icon: BookOpen,
      color: "bg-orange-500/10",
      iconColor: "text-orange-500",
      columns: [
        { key: "id", header: t("columns.id"), sortable: true },
        {
          key: "name",
          header: t("columns.subject"),
          sortable: true,
          filterable: true,
        },
        { key: "grade", header: t("columns.grade"), sortable: true },
        {
          key: "price",
          header: t("columns.price"),
          render: (value?: number | null) =>
            typeof value === "number" && !isNaN(value)
              ? `${value.toFixed(2)} MAD`
              : "-",
        },
        { key: "duration", header: t("columns.duration"), sortable: true },
        { key: "centerId", header: t("columns.adminId") },

        {
          key: "createdAt",
          header: t("columns.created"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
        {
          key: "updatedAt",
          header: t("columns.updatedAt"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
      ] as ColumnDef<Subject>[],
      fetchData: async () => (await getDb().subjects.toArray()).filter(isActive),
    },

    teacherSubjects: {
      name: t("tables.teacherSubjects"),
      icon: GraduationCap,
      color: "bg-teal-500/10",
      iconColor: "text-teal-500",
      columns: [
        { key: "id", header: t("columns.id"), sortable: true },
        { key: "teacherId", header: t("columns.teacherId"), sortable: true },
        { key: "subjectId", header: t("columns.subjectId"), sortable: true },
        {
          key: "percentage",
          header: t("columns.percentage"),
          render: (value?: number) => (value ? `${value}%` : "-"),
        },
        {
          key: "assignedAt",
          header: t("columns.assignedAt"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },

        {
          key: "createdAt",
          header: t("columns.created"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
        {
          key: "updatedAt",
          header: t("columns.updatedAt"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
      ] as ColumnDef<TeacherSubject>[],
      fetchData: async () => (await getDb().teacherSubjects.toArray()).filter(isActive),
    },

    studentSubjects: {
      name: t("tables.studentSubjects"),
      icon: Users,
      color: "bg-indigo-500/10",
      iconColor: "text-indigo-500",
      columns: [
        { key: "id", header: t("columns.id"), sortable: true },
        { key: "studentId", header: t("columns.studentId"), sortable: true },
        { key: "subjectId", header: t("columns.subjectId"), sortable: true },
        { key: "teacherId", header: t("columns.teacherId"), sortable: true },
        {
          key: "enrolledAt",
          header: t("columns.enrolledAt"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
        { key: "adminId", header: t("columns.adminId") },

        {
          key: "createdAt",
          header: t("columns.created"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
        {
          key: "updatedAt",
          header: t("columns.updatedAt"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
      ] as ColumnDef<StudentSubject>[],
      fetchData: async () => (await getDb().studentSubjects.toArray()).filter(isActive),
    },

    receipts: {
      name: t("tables.receipts"),
      icon: Receipt,
      color: "bg-red-500/10",
      iconColor: "text-red-500",
      columns: [
        { key: "id", header: t("columns.id"), sortable: true },
        {
          key: "receiptNumber",
          header: t("columns.receiptNumber"),
          sortable: true,
          filterable: true,
        },
        {
          key: "amount",
          header: t("columns.amount"),
          sortable: true,
          render: (value?: number | null) =>
            typeof value === "number" && !isNaN(value)
              ? `${value.toFixed(2)} MAD`
              : "-",
        },
        {
          key: "type",
          header: t("columns.type"),
          render: (value: string) => (
            <Badge
              variant={value === "STUDENT_PAYMENT" ? "default" : "secondary"}
            >
              {value === "STUDENT_PAYMENT"
                ? t("types.student")
                : t("types.teacher")}
            </Badge>
          ),
        },
        { key: "paymentMethod", header: t("columns.method") },
        {
          key: "date",
          header: t("columns.date"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
        { key: "studentId", header: t("columns.studentId") },
        { key: "teacherId", header: t("columns.teacherId") },
        { key: "adminId", header: t("columns.adminId") },

        {
          key: "createdAt",
          header: t("columns.created"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
        {
          key: "updatedAt",
          header: t("columns.updatedAt"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
      ] as ColumnDef<ReceiptType>[],
      fetchData: async () => (await getDb().receipts.toArray()).filter(isActive),
    },

    schedules: {
      name: t("tables.schedules"),
      icon: Calendar,
      color: "bg-cyan-500/10",
      iconColor: "text-cyan-500",
      columns: [
        { key: "id", header: t("columns.id"), sortable: true },
        { key: "day", header: t("columns.day"), sortable: true },
        { key: "startTime", header: t("columns.startTime"), sortable: true },
        { key: "endTime", header: t("columns.endTime") },
        {
          key: "subjectName",
          header: t("columns.subject"),
          sortable: true,
          filterable: true,
        },
        {
          key: "teacherName",
          header: t("columns.teacher"),
          sortable: true,
          filterable: true,
        },
        { key: "roomId", header: t("columns.room") },
        { key: "teacherId", header: t("columns.teacherId") },
        { key: "subjectId", header: t("columns.subjectId") },
        { key: "adminId", header: t("columns.adminId") },
        { key: "centerId", header: t("columns.adminId") },

        {
          key: "createdAt",
          header: t("columns.created"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
        {
          key: "updatedAt",
          header: t("columns.updatedAt"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
      ] as ColumnDef<
        Schedule & { teacherName?: string; subjectName?: string }
      >[],
      fetchData: async () => {
        const [rawSchedules, rawTeachers, rawSubjects] = await Promise.all([
          getDb().schedules.toArray(),
          getDb().teachers.toArray(),
          getDb().subjects.toArray(),
        ]);

        const schedules = rawSchedules.filter(isActive);
        const teachers = rawTeachers.filter(isActive);
        const subjects = rawSubjects.filter(isActive);

        const teacherMap = new Map(teachers.map((t) => [t.id, t.name]));
        const subjectMap = new Map(subjects.map((s) => [s.id, s.name]));

        return schedules.map((schedule) => ({
          ...schedule,
          teacherName: teacherMap.get(schedule.teacherId) || t("unknown"),
          subjectName: subjectMap.get(schedule.subjectId) || t("unknown"),
        }));
      },
    },

    centers: {
      name: t("tables.centers"),
      icon: Building2,
      color: "bg-indigo-500/10",
      iconColor: "text-indigo-500",
      columns: [
        { key: "id", header: t("columns.id"), sortable: true },
        {
          key: "name",
          header: t("columns.name"),
          sortable: true,
          filterable: true,
        },
        { key: "address", header: t("columns.address") },
        { key: "phone", header: t("columns.phone") },
        {
          key: "classrooms",
          header: t("columns.classrooms"),
          render: (value: string[]) => value?.join(", ") || "-",
        },
        {
          key: "workingDays",
          header: t("columns.workingDays"),
          render: (value: string[]) => value?.join(", ") || "-",
        },
        { key: "paymentStartDay", header: t("columns.paymentStartDay") },
        { key: "paymentEndDay", header: t("columns.paymentEndDay") },
        { key: "academicYear", header: t("columns.academicYear") },
        { key: "staffEntryDate", header: t("columns.staffEntryDate") },
        { key: "studentEntryDate", header: t("columns.studentEntryDate") },
        { key: "schoolEndDateBac", header: t("columns.schoolEndDateBac") },
        { key: "schoolEndDateOther", header: t("columns.schoolEndDateOther") },
        { key: "homeTitle", header: t("columns.homeTitle") },
        { key: "homeSubtitle", header: t("columns.homeSubtitle") },
        { key: "homeBadge", header: t("columns.homeBadge") },
        { key: "homeDescription", header: t("columns.homeDescription") },
        { key: "homeCtaText", header: t("columns.homeCtaText") },
        { key: "homePhone", header: t("columns.homePhone") },
        { key: "homeAddress", header: t("columns.homeAddress") },
        {
          key: "publicRegistrationEnabled",
          header: t("columns.publicRegistrationEnabled"),
          render: (value: boolean) => (value ? t("yes") : t("no")),
        },
        {
          key: "admins",
          header: t("columns.admins"),
          render: (value: string[]) => value?.join(", ") || "-",
        },
        { key: "adminId", header: t("columns.adminId") },

        {
          key: "createdAt",
          header: t("columns.created"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
        {
          key: "updatedAt",
          header: t("columns.updatedAt"),
          sortable: true,
          render: (v: number) => formatDate(v),
        },
      ] as ColumnDef<Center>[],
      fetchData: async () => (await getDb().centers.toArray()).filter(isActive),
    },

    changeLog: {
      name: t("tables.changeLog"),
      icon: History,
      color: "bg-slate-500/10",
      iconColor: "text-slate-500",
      columns: [
        { key: "id", header: t("columns.id"), sortable: true },
        { key: "at", header: t("columns.date"), sortable: true, render: (v: number) => formatDate(v) },
        { key: "table", header: "Table", sortable: true },
        { key: "recordId", header: "Record ID", sortable: true },
        { key: "op", header: "Action", sortable: true },
        { key: "actor", header: "Actor", sortable: true },
        { key: "changes", header: "Changes" },
      ] as ColumnDef<any>[],
      fetchData: () => getDb().changeLog.orderBy("at").reverse().toArray(),
    },
  };

  const [selectedTable, setSelectedTable] = useState<
    keyof typeof TABLE_CONFIGS | null
  >(null);
  const [tableData, setTableData] = useState<any[]>([]);
  const [tableCounts, setTableCounts] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [hasRealData, setHasRealData] = useState(true);

  const refreshTableCounts = async () => {
    const counts: Record<string, number> = {};
    for (const [key, config] of Object.entries(TABLE_CONFIGS)) {
      if (HIDDEN_TABLES.has(key)) continue;
      const data = await config.fetchData();
      counts[key] = data.length;
    }
    setTableCounts(counts);
    setHasRealData(await hasRealCenterData());
  };

  // Load counts for all tables
  useEffect(() => {
    refreshTableCounts();
  }, []);

  // Load data when table is selected
  useEffect(() => {
    if (!selectedTable) return;

    const loadData = async () => {
      setIsLoading(true);
      try {
        const config = TABLE_CONFIGS[selectedTable];
        const data = await config.fetchData();
        setTableData(data);
      } catch (error) {
        console.error("Failed to load table data:", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [selectedTable]);

  const performExport = async (
    prefix: string = "database_export",
  ): Promise<boolean> => {
    if (prefix === "database_autosave") {
      return performFreeAutoBackup();
    }
    return performFreeDatabaseExport();
  };


  const handleExportAll = async () => {
    setIsLoading(true);
    try {
      const exported = await performExport("database_export");
      if (!exported) return;
      markBackupDone();
      toast.success(t("toast.exportSuccess"));
    } catch (error) {
      console.error("Failed to export data:", error);
      toast.error(t("toast.exportError"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleAutoSave = async () => {
    try {
      await performExport("database_autosave");
      markBackupDone();
      toast.success(t("autoSave.savedToast"));
    } catch (error) {
      console.error("Auto-save failed:", error);
    }
  };

  useAutoBackup(handleAutoSave);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tSafeImport = useNextIntlTranslations("safeImport");
  const [isImporting, setIsImporting] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importAnalysis, setImportAnalysis] =
    useState<BackupAnalysisResult | null>(null);
  const [lastImportSummary, setLastImportSummary] =
    useState<ImportExecutionResult | null>(null);
  const [isUndoingImport, setIsUndoingImport] = useState(false);
  const [isSeedingDemo, setIsSeedingDemo] = useState(false);
  const [demoDialogOpen, setDemoDialogOpen] = useState(false);

  const handleConfirmSeedDemo = async () => {
    setDemoDialogOpen(false);
    setIsSeedingDemo(true);
    try {
      const { admin } = await seedCenterDemoData(locale);
      await login(admin);
      await refreshTableCounts();
      toast.success(t("toast.demoSuccess"));
    } catch (error) {
      console.error("Failed to seed demo data:", error);
      toast.error(t("toast.demoError"));
    } finally {
      setIsSeedingDemo(false);
    }
  };

  const handleFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (fileInputRef.current) fileInputRef.current.value = "";

    setIsImporting(true);
    try {
      const analysis = await analyzeBackup(file, "center-free");
      setImportAnalysis(analysis);
      setImportDialogOpen(true);
    } catch (error) {
      console.error("Failed to analyze backup file:", error);
      toast.error(t("toast.importInvalidFile"));
    } finally {
      setIsImporting(false);
    }
  };

  const handleUndoImport = async () => {
    if (isUndoingImport) return;
    setIsUndoingImport(true);
    try {
      await undoLastImport("center-free");
      await refreshTableCounts();
      setLastImportSummary(null);
      toast.success(tSafeImport("undoSuccess"));
    } catch (error) {
      console.error("Undo import failed:", error);
      toast.error(tSafeImport("undoError"));
    } finally {
      setIsUndoingImport(false);
    }
  };

  return (
    <div className="space-y-6" dir={direction}>
      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="space-y-1">
          <PageHeader title={t("title")} subtitle={t("description")} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!hasRealData && (
            <Button
              onClick={() => setDemoDialogOpen(true)}
              disabled={isSeedingDemo || isImporting || isLoading}
              variant="outline"
              className="gap-2 border-amber-500/40 bg-amber-500/5 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15"
            >
              <Sparkles className="h-4 w-4 text-amber-500" />
              {isSeedingDemo ? t("demoButton.loading") : t("demoButton.default")}
            </Button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleFileSelected}
            className="hidden"
          />
          <Button
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting || isLoading || isSeedingDemo}
            variant="outline"
            className="gap-2"
          >
            <Upload className="h-4 w-4" />
            {isImporting
              ? t("importButton.loading")
              : t("importButton.default")}
          </Button>
          <Button
            onClick={handleExportAll}
            disabled={isLoading || isImporting || isSeedingDemo}
            className="gap-2"
          >
            <Download className="h-4 w-4" />
            {isLoading ? t("exportButton.loading") : t("exportButton.default")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <BackupReminderBanner
          runExport={performFreeDatabaseExport}
          hideQuietBackupButton
        />
        <FolderBackupCard />
      </div>

      {lastImportSummary && (
        <Card className="border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/20">
          <CardHeader className="pb-2 flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-semibold">
                {tSafeImport("summaryTitle")}
              </CardTitle>
              <CardDescription className="text-xs">
                {tSafeImport("importSuccess", {
                  added: lastImportSummary.totals.added,
                  replaced: lastImportSummary.totals.replaced,
                  skipped: lastImportSummary.totals.skipped,
                })}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleUndoImport}
                disabled={isUndoingImport}
              >
                {tSafeImport("undoImport")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setLastImportSummary(null)}
              >
                {tSafeImport("dismiss")}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {Object.entries(lastImportSummary.perTable)
                .filter(
                  ([, c]) => c.added > 0 || c.replaced > 0 || c.skipped > 0,
                )
                .map(([table, counts]) => (
                  <div
                    key={table}
                    className="rounded border bg-background/80 px-2.5 py-1.5 flex items-center justify-between"
                  >
                    <span className="font-medium">{table}</span>
                    <span className="text-muted-foreground">
                      +{counts.added} / ~{counts.replaced} / ={counts.skipped}
                    </span>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Demo data confirmation dialog */}
      <AlertDialog open={demoDialogOpen} onOpenChange={setDemoDialogOpen}>
        <AlertDialogContent dir={direction}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("demoDialog.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("demoDialog.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel>{t("demoDialog.cancel")}</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={handleConfirmSeedDemo}
              disabled={isSeedingDemo}
            >
              {t("demoDialog.confirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <SafeImportDialog
        open={importDialogOpen}
        onOpenChange={(open) => {
          setImportDialogOpen(open);
          if (!open) setImportAnalysis(null);
        }}
        analysis={importAnalysis}
        onImportComplete={async (result) => {
          setLastImportSummary(result);
          await refreshTableCounts();
        }}
      />

      {/* Table Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {Object.entries(TABLE_CONFIGS)
          .filter(([key]) => !HIDDEN_TABLES.has(key))
          .map(([key, config]) => {
            const Icon = config.icon;
            const count = tableCounts[key] || 0;

            return (
              <Card
                key={key}
                className="cursor-pointer hover:shadow-lg transition-shadow"
                onClick={() =>
                  setSelectedTable(key as keyof typeof TABLE_CONFIGS)
                }
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className={`p-2 rounded-lg ${config.color}`}>
                      <Icon className={`h-5 w-5 ${config.iconColor}`} />
                    </div>
                    <Badge variant="secondary">{count}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <CardTitle className="text-lg text-center">
                    {config.name}
                  </CardTitle>
                  <CardDescription className="text-sm mt-1 text-center">
                    {count} {count === 1 ? t("record") : t("records")}
                  </CardDescription>
                </CardContent>
              </Card>
            );
          })}
      </div>

      {/* Modal with table data */}
      {selectedTable && (
        <GenericDataTableModal
          open={!!selectedTable}
          onOpenChange={(open) => !open && setSelectedTable(null)}
          modalTitle={TABLE_CONFIGS[selectedTable].name}
          modalDescription={t("modalDescription", {
            table: TABLE_CONFIGS[selectedTable].name.toLowerCase(),
          })}
          data={tableData}
          columns={TABLE_CONFIGS[selectedTable].columns as any}
          searchPlaceholder={t("searchPlaceholder", {
            table: TABLE_CONFIGS[selectedTable].name.toLowerCase(),
          })}
          emptyMessage={t("emptyMessage", {
            table: TABLE_CONFIGS[selectedTable].name.toLowerCase(),
          })}
          pageSize={5}
          dir={direction}
          translations={{
            previous: t("pagination.previous"),
            next: t("pagination.next"),
            pageOf: t("pagination.pageOf"),
            result: t("pagination.result"),
            results: t("pagination.results"),
            yes: t("yes"),
            no: t("no"),
            actions: t("pagination.actions"),
            noData: t("pagination.noData"),
          }}
        />
      )}
    </div>
  );
}
