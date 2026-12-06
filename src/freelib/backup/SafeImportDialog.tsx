"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  analyzeBackup,
  type BackupAnalysisResult,
  executeImportBackup,
  type ImportExecutionResult,
} from "./importBackup";
import { toast } from "sonner";

interface SafeImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  analysis: BackupAnalysisResult | null;
  onImportComplete: (result: ImportExecutionResult) => void;
}

export function SafeImportDialog({
  open,
  onOpenChange,
  analysis,
  onImportComplete,
}: SafeImportDialogProps) {
  const t = useTranslations("safeImport");
  const locale = useLocale();
  const dir = locale === "ar" ? "rtl" : "ltr";

  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [isImporting, setIsImporting] = useState(false);

  const handleConfirm = async () => {
    if (!analysis || !analysis.valid || isImporting) return;
    setIsImporting(true);
    try {
      const result = await executeImportBackup(analysis, mode);
      toast.success(
        t("importSuccess", {
          added: result.totals.added,
          replaced: result.totals.replaced,
          skipped: result.totals.skipped,
        }),
      );
      onImportComplete(result);
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("importFailed"),
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir={dir}
        className="w-[95vw] max-w-[620px] max-h-[88vh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <span>{t("dialogTitle")}</span>
          </DialogTitle>
          <DialogDescription>{t("dialogDescription")}</DialogDescription>
        </DialogHeader>

        {!analysis ? null : !analysis.valid ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>{t("invalidFileTitle")}</AlertTitle>
            <AlertDescription>
              <ul className="list-disc ps-4 mt-1 space-y-1 text-xs">
                {analysis.problems.map((problem, idx) => (
                  <li key={idx}>{problem}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : (
          <div className="space-y-4">
            {/* Format Info */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="font-medium">{t("detectedFormat")}:</span>
                <Badge variant="outline">
                  {analysis.detectedFormat === "legacy-v0"
                    ? t("formatLegacy")
                    : t("formatV1")}
                </Badge>
              </div>
              {analysis.exportedAt && (
                <span className="text-muted-foreground">
                  {new Date(analysis.exportedAt).toLocaleString(locale)}
                </span>
              )}
            </div>

            {/* Table comparison: In file vs In app */}
            <div className="rounded-md border overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="text-start px-3 py-2 font-medium">
                      {t("colTable")}
                    </th>
                    <th className="text-end px-3 py-2 font-medium">
                      {t("colInFile")}
                    </th>
                    <th className="text-end px-3 py-2 font-medium">
                      {t("colInApp")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {analysis.tableStats.map((stat) => (
                    <tr key={stat.table}>
                      <td className="px-3 py-1.5 font-medium">{stat.table}</td>
                      <td className="px-3 py-1.5 text-end">{stat.inFile}</td>
                      <td className="px-3 py-1.5 text-end text-muted-foreground">
                        {stat.inApp}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Choose Merge or Replace */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("chooseMode")}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode("merge")}
                  className={`text-start rounded-lg border p-3 transition-colors cursor-pointer ${
                    mode === "merge"
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "hover:bg-muted/50"
                  }`}
                >
                  <p className="font-semibold text-sm">{t("mergeTitle")}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t("mergeDesc")}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("replace")}
                  className={`text-start rounded-lg border p-3 transition-colors cursor-pointer ${
                    mode === "replace"
                      ? "border-destructive bg-destructive/5 ring-1 ring-destructive"
                      : "hover:bg-muted/50"
                  }`}
                >
                  <p className="font-semibold text-sm text-destructive">
                    {t("replaceTitle")}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t("replaceDesc")}
                  </p>
                </button>
              </div>
            </div>

            <Alert className="border-sky-500/30 bg-sky-50/70 dark:bg-sky-950/20">
              <ShieldCheck className="h-4 w-4 text-sky-600" />
              <AlertDescription className="text-xs">
                {t("safetyCopyNotice")}
              </AlertDescription>
            </Alert>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isImporting}
          >
            {t("cancel")}
          </Button>
          {analysis?.valid && (
            <Button
              type="button"
              variant={mode === "replace" ? "destructive" : "default"}
              onClick={handleConfirm}
              disabled={isImporting}
              className="gap-1.5"
            >
              {isImporting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isImporting ? t("importing") : t("confirmImport")}</span>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export { analyzeBackup };
