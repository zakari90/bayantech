"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Database,
  FileJson,
  FolderSync,
  HardDrive,
  History,
  Info,
  LayoutDashboard,
  ShieldCheck,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import LanguageSwitcher from "@/components/centermanagementcomponents/freeinUse/LanguageSwitcher";
import { ModeToggle } from "@/components/centermanagementcomponents/freeinUse/ModeToggle";
import PublicFooter from "@/components/PublicFooter";
import { useIsOnline } from "@/hooks/useOnlineStatus";
import {
  ensurePersistentStorage,
  type PersistStatus,
} from "@/freelib/storage/persist";
import { getLastBackupAt } from "@/freelib/backup/backupStatus";
import { getAutoSaveFileState } from "@/freelib/backup/autoSaveFile";
import { getFolderState, type FolderState } from "@/freelib/backup/folderBackup";

export default function CenterHowItWorksPage() {
  const t = useTranslations("CenterHowItWorks");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const isOnline = useIsOnline();

  const [activeStep, setActiveStep] = useState(1);
  const [persistStatus, setPersistStatus] = useState<PersistStatus | null>(
    null,
  );
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);
  const [folderInfo, setFolderInfo] = useState<{
    state: FolderState;
    name?: string;
  }>({ state: "none" });

  useEffect(() => {
    let mounted = true;
    setLastBackupAt(getLastBackupAt());

    ensurePersistentStorage().then((status) => {
      if (mounted) setPersistStatus(status);
    });

    Promise.all([
      getFolderState(),
      getAutoSaveFileState("center-free"),
    ]).then(([folder, autoFile]) => {
      if (!mounted) return;
      if (folder.state !== "none" && folder.state !== "unsupported") {
        setFolderInfo(folder);
      } else if (autoFile.state !== "none" && autoFile.state !== "unsupported") {
        setFolderInfo(autoFile);
      } else {
        setFolderInfo(folder);
      }
    });

    return () => {
      mounted = false;
    };
  }, []);

  const steps = useMemo(
    () => [
      {
        number: 1,
        shortTitle: t("steps.step1.shortTitle"),
        title: t("steps.step1.title"),
        tag: t("steps.step1.tag"),
        description: t("steps.step1.description"),
        points: [
          t("steps.step1.points.0"),
          t("steps.step1.points.1"),
          t("steps.step1.points.2"),
          t("steps.step1.points.3"),
        ],
        calloutTitle: t("steps.step1.calloutTitle"),
        calloutText: t("steps.step1.calloutText"),
        icon: HardDrive,
        accent: "from-indigo-500 to-blue-600",
        pillBg: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
      },
      {
        number: 2,
        shortTitle: t("steps.step2.shortTitle"),
        title: t("steps.step2.title"),
        tag: t("steps.step2.tag"),
        description: t("steps.step2.description"),
        points: [
          t("steps.step2.points.0"),
          t("steps.step2.points.1"),
          t("steps.step2.points.2"),
          t("steps.step2.points.3"),
        ],
        calloutTitle: t("steps.step2.calloutTitle"),
        calloutText: t("steps.step2.calloutText"),
        icon: FileJson,
        accent: "from-cyan-500 to-blue-600",
        pillBg: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
      },
      {
        number: 3,
        shortTitle: t("steps.step3.shortTitle"),
        title: t("steps.step3.title"),
        tag: t("steps.step3.tag"),
        description: t("steps.step3.description"),
        points: [
          t("steps.step3.points.0"),
          t("steps.step3.points.1"),
          t("steps.step3.points.2"),
          t("steps.step3.points.3"),
        ],
        calloutTitle: t("steps.step3.calloutTitle"),
        calloutText: t("steps.step3.calloutText"),
        icon: FolderSync,
        accent: "from-emerald-500 to-teal-600",
        pillBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      },
      {
        number: 4,
        shortTitle: t("steps.step4.shortTitle"),
        title: t("steps.step4.title"),
        tag: t("steps.step4.tag"),
        description: t("steps.step4.description"),
        points: [
          t("steps.step4.points.0"),
          t("steps.step4.points.1"),
          t("steps.step4.points.2"),
          t("steps.step4.points.3"),
        ],
        calloutTitle: t("steps.step4.calloutTitle"),
        calloutText: t("steps.step4.calloutText"),
        icon: History,
        accent: "from-amber-500 to-orange-600",
        pillBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
      },
    ],
    [t],
  );

  const currentStep =
    steps.find((s) => s.number === activeStep) ?? steps[0];
  const CurrentIcon = currentStep.icon;

  const formattedLastBackup = lastBackupAt
    ? new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(lastBackupAt))
    : t("status.neverBackedUp");

  const persistLabel =
    persistStatus === null
      ? t("status.persistChecking")
      : persistStatus === "persisted" || persistStatus === "granted"
        ? t("status.persistOk")
        : persistStatus === "denied"
          ? t("status.persistWarn")
          : t("status.persistUnsupported");

  const folderLabel =
    folderInfo.state === "ready"
      ? t("status.folderReady", { name: folderInfo.name ?? "" })
      : folderInfo.state === "needs-permission"
        ? t("status.folderNeedsPerm", { name: folderInfo.name ?? "" })
        : folderInfo.state === "unsupported"
          ? t("status.folderUnsupported")
          : t("status.folderNone");

  const DirArrow = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div
      className="min-h-screen flex flex-col bg-linear-to-b from-slate-50 via-white to-slate-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950"
      dir={isRtl ? "rtl" : "ltr"}
    >
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 h-14 border-b bg-background/95 backdrop-blur-md">
        <div className="container mx-auto max-w-6xl h-full px-4 flex items-center justify-end gap-2">
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ModeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 container mx-auto max-w-6xl px-4 py-8 sm:py-12 space-y-10">
        {/* Hero */}
        <section className="text-center max-w-3xl mx-auto space-y-4">
          <Badge
            variant="outline"
            className="px-3 py-1 rounded-full border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300 gap-1.5"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{t("badge")}</span>
          </Badge>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-foreground">
            {t("title")}
          </h1>
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
            {t("subtitle")}
          </p>
        </section>

        {/* Live Status on This Device */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {t("deviceStatusTitle")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t("deviceStatusSubtitle")}
              </p>
            </div>
            <Button asChild size="sm" className="gap-1.5 self-start sm:self-auto">
              <Link href="/admin/database">
                <Database className="h-4 w-4" />
                <span>{t("openDatabase")}</span>
              </Link>
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="border-border/60">
              <CardContent className="p-4 flex items-start gap-3">
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    isOnline
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  }`}
                >
                  {isOnline ? (
                    <Wifi className="h-4 w-4" />
                  ) : (
                    <WifiOff className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">
                    {t("status.network")}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-foreground mt-0.5">
                    {isOnline ? t("status.online") : t("status.offline")}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardContent className="p-4 flex items-start gap-3">
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    persistStatus === "persisted" || persistStatus === "granted"
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  }`}
                >
                  <HardDrive className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">
                    {t("status.persist")}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-foreground mt-0.5">
                    {persistLabel}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardContent className="p-4 flex items-start gap-3">
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    lastBackupAt
                      ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                      : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                  }`}
                >
                  <FileJson className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">
                    {t("status.lastBackup")}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-foreground mt-0.5 truncate">
                    {formattedLastBackup}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardContent className="p-4 flex items-start gap-3">
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    folderInfo.state === "ready"
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  <FolderSync className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">
                    {t("status.folderSync")}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-foreground mt-0.5 truncate">
                    {folderLabel}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Interactive 4-Layer Architecture Explorer */}
        <section className="space-y-5">
          <h2 className="text-2xl font-bold text-foreground text-center">
            {t("stepsHeading")}
          </h2>

          {/* Step Tabs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {steps.map((step) => {
              const Icon = step.icon;
              const isSelected = step.number === activeStep;
              return (
                <button
                  key={step.number}
                  type="button"
                  onClick={() => setActiveStep(step.number)}
                  className={`flex items-center gap-2.5 p-3.5 rounded-xl border text-start transition-all cursor-pointer ${
                    isSelected
                      ? "border-blue-500 bg-blue-500/10 shadow-sm ring-1 ring-blue-500/30"
                      : "border-border bg-card hover:bg-muted/60"
                  }`}
                >
                  <div className={`p-2 rounded-lg shrink-0 ${step.pillBg}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-foreground leading-tight">
                    {step.shortTitle}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Step Detail Card */}
          <Card className="overflow-hidden border-border/70 shadow-md">
            <div className={`h-1.5 w-full bg-linear-to-r ${currentStep.accent}`} />
            <CardContent className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`p-3 rounded-xl ${currentStep.pillBg}`}>
                    <CurrentIcon className="h-6 w-6" />
                  </div>
                  <div>
                    <Badge variant="secondary" className="mb-1 text-[11px]">
                      {currentStep.tag}
                    </Badge>
                    <h3 className="text-xl sm:text-2xl font-bold text-foreground">
                      {currentStep.title}
                    </h3>
                  </div>
                </div>
              </div>

              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                {currentStep.description}
              </p>

              <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {currentStep.points.map((point, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 p-3.5 rounded-xl bg-muted/40 border border-border/50 text-xs sm:text-sm text-foreground"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{point}</span>
                  </li>
                ))}
              </ul>

              <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-950 dark:text-amber-200">
                <Info className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm space-y-0.5">
                  <div className="font-bold">{currentStep.calloutTitle}</div>
                  <p className="opacity-90">{currentStep.calloutText}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* All 4 Cards Overview (Printable / Quick Scan) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {steps.map((step) => {
              const Icon = step.icon;
              return (
                <Card
                  key={step.number}
                  className="border-border/60 hover:border-border transition-colors"
                >
                  <CardContent className="p-5 space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className={`p-2 rounded-lg ${step.pillBg}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <h4 className="font-bold text-sm sm:text-base text-foreground">
                        {step.title}
                      </h4>
                    </div>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {step.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Quick Comparison Table */}
        <section className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-foreground">
            {t("comparisonTitle")}
          </h2>
          <Card className="overflow-hidden border-border/60">
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-start">
                <thead className="bg-muted/60 border-b text-muted-foreground">
                  <tr>
                    <th className="p-3.5 text-start font-semibold">
                      {t("comparison.colMethod")}
                    </th>
                    <th className="p-3.5 text-start font-semibold">
                      {t("comparison.colOffline")}
                    </th>
                    <th className="p-3.5 text-start font-semibold">
                      {t("comparison.colClearData")}
                    </th>
                    <th className="p-3.5 text-start font-semibold">
                      {t("comparison.colDeviceLoss")}
                    </th>
                    <th className="p-3.5 text-start font-semibold">
                      {t("comparison.colBestFor")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  <tr>
                    <td className="p-3.5 font-semibold text-foreground">
                      {t("comparison.row1Method")}
                    </td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t("comparison.yes")}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
                        <XCircle className="h-3.5 w-3.5" />
                        {t("comparison.no")}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
                        <XCircle className="h-3.5 w-3.5" />
                        {t("comparison.no")}
                      </span>
                    </td>
                    <td className="p-3.5 text-muted-foreground">
                      {t("comparison.row1Best")}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-3.5 font-semibold text-foreground">
                      {t("comparison.row2Method")}
                    </td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t("comparison.yes")}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t("comparison.yes")}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {t("comparison.depends")}
                      </span>
                    </td>
                    <td className="p-3.5 text-muted-foreground">
                      {t("comparison.row2Best")}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-3.5 font-semibold text-foreground">
                      {t("comparison.row3Method")}
                    </td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t("comparison.yes")}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t("comparison.yes")}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {t("comparison.depends")}
                      </span>
                    </td>
                    <td className="p-3.5 text-muted-foreground">
                      {t("comparison.row3Best")}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </section>

        {/* Bottom CTA */}
        <section>
          <Card className="bg-linear-to-br from-blue-600/10 via-cyan-500/10 to-indigo-600/10 border-blue-500/20">
            <CardContent className="p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-lg sm:text-xl font-bold text-foreground">
                  {t("ctaTitle")}
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl">
                  {t("ctaSubtitle")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 shrink-0">
                <Button asChild variant="outline" className="gap-1.5">
                  <Link href="/admin">
                    <LayoutDashboard className="h-4 w-4" />
                    <span>{t("openDashboard")}</span>
                  </Link>
                </Button>
                <Button asChild className="gap-1.5">
                  <Link href="/admin/database">
                    <Database className="h-4 w-4" />
                    <span>{t("openDatabase")}</span>
                    <DirArrow className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
