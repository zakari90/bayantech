"use client";

import { CacheStatusDot } from "@/components/cache-status-indicator";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import PublicFooter from "@/components/PublicFooter";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isDatabaseCreated } from "@/freelib/dexie/dbSchema";
import { centerActions } from "@/freelib/dexie/freedexieaction";
import {
  attendanceActions,
  getScheduleDb,
  isScheduleDatabaseCreated,
  timeTableActions,
} from "@/freelib/dexie/scheduleDb";
import {
  hasRealScheduleData,
  hasScheduleData,
  seedScheduleDemoData,
} from "@/freelib/seedDemoData";
import { useAutoBackup } from "@/hooks/useAutoBackup";
import { BackupReminderBanner } from "@/freelib/backup/BackupReminderBanner";
import { FolderBackupCard } from "@/freelib/backup/FolderBackupCard";
import { initFolderBackupSync } from "@/freelib/backup/folderBackupScheduler";
import { useAutoBackupToast } from "@/freelib/backup/useAutoBackupToast";
import { markBackupDone } from "@/freelib/backup/backupStatus";
import { useCacheStatusStore } from "@/stores/useCacheStatusStore";
import { performCombinedScheduleBackup } from "@/utils/backupUtils";
import { HelpCircle, Home, Loader2, Moon, PlayCircle, Sparkles, Sun } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { trackTelemetry } from "@/lib/telemetry";
import { AttendanceModule } from "./attendance/components/AttendanceModule";
import FreeTimeTableManagement from "./attendance/components/FreeTimeTableManagement";
import { WelcomeDialog } from "./attendance/components/WelcomeDialog";

function SchedulePageContent() {
  const locale = useLocale();
  const tAdmin = useTranslations("AdminLayout");
  const { theme, setTheme } = useTheme();
  const [showWelcome, setShowWelcome] = useState(false);
  const [hasRealData, setHasRealData] = useState(true);

  useEffect(() => {
    // Check for first visit (empty state) without triggering creation
    const checkInitialState = async () => {
      const dbExists = await isDatabaseCreated();
      const scheduleDbExists = await isScheduleDatabaseCreated();

      if (!dbExists && !scheduleDbExists) {
        setShowWelcome(true);
        return;
      }

      // If they exist, verify if they are actually empty
      const [centers, schedules, sessions] = await Promise.all([
        centerActions.getAll(),
        timeTableActions.getAll(),
        attendanceActions.getAllSessions(),
      ]);

      if (
        centers.length === 0 &&
        schedules.length === 0 &&
        sessions.length === 0
      ) {
        setShowWelcome(true);
      }
    };

    checkInitialState();
  }, []);

  useEffect(() => {
    useCacheStatusStore.getState().checkAllPages(locale);
  }, [locale]);

  const tAttendance = useTranslations("AttendanceRegister");
  const tTimetable = useTranslations("TimetableManagement");
  const tManager = useTranslations("ManagerLayout");
  const t_shared = useTranslations("AllTablesViewer");

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const base = `/${locale}`;

  const tabParam = searchParams.get("tab") || "schedule";
  const [activeTab, setActiveTab] = useState(tabParam);
  const [hasVisitedAttendance, setHasVisitedAttendance] = useState(
    tabParam === "attendance",
  );
  const [hasVisitedSchedule, setHasVisitedSchedule] = useState(
    tabParam === "schedule",
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [isSeedingDemo, setIsSeedingDemo] = useState(false);
  const [showDemoConfirm, setShowDemoConfirm] = useState(false);

  const runScheduleDemoSeed = async () => {
    setIsSeedingDemo(true);
    try {
      await seedScheduleDemoData(locale);
      setShowWelcome(false);
      setShowDemoConfirm(false);
      setRefreshKey((prev) => prev + 1);
      toast.success(tAttendance("demoSuccess"));
    } catch (error) {
      console.error("Failed to seed schedule demo data:", error);
      toast.error(tAttendance("demoError"));
    } finally {
      setIsSeedingDemo(false);
    }
  };

  const handleDemoButtonClick = async () => {
    try {
      const exists = await hasScheduleData();
      if (exists) {
        setShowDemoConfirm(true);
        return;
      }
      await runScheduleDemoSeed();
    } catch (error) {
      console.error("Failed to inspect schedule data:", error);
      toast.error(tAttendance("demoError"));
    }
  };

  useEffect(() => {
    const currentTabFromUrl = searchParams.get("tab") || "schedule";
    setActiveTab(currentTabFromUrl);
    if (currentTabFromUrl === "attendance") {
      setHasVisitedAttendance(true);
      trackTelemetry("ATTENDANCE_FIRST_USE", "attendance_telemetry_sent");
    }
    if (currentTabFromUrl === "schedule") {
      setHasVisitedSchedule(true);
      trackTelemetry("SCHEDULE_TAB_USED", "schedule_tab_telemetry_sent");
    }
  }, [searchParams]);

  const handleScheduleChange = () => {
    setRefreshKey((prev: number) => prev + 1);
  };

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    if (value === "attendance") {
      setHasVisitedAttendance(true);
      trackTelemetry("ATTENDANCE_FIRST_USE", "attendance_telemetry_sent");
    }
    if (value === "schedule") {
      setHasVisitedSchedule(true);
      trackTelemetry("SCHEDULE_TAB_USED", "schedule_tab_telemetry_sent");
    }

    const url = new URL(window.location.href);
    url.searchParams.set("tab", value);
    window.history.replaceState(null, "", url.toString());
  };

  const handleAutoSave = async () => {
    try {
      await performCombinedScheduleBackup();
      markBackupDone();
      toast.success(t_shared("autoSave.savedToast"));
    } catch (error) {
      console.error("Auto-save failed:", error);
    }
  };

  useAutoBackup(handleAutoSave);

  useEffect(() => {
    initFolderBackupSync();
  }, []);

  useAutoBackupToast();

  useEffect(() => {
    hasRealScheduleData()
      .then(setHasRealData)
      .catch(() => setHasRealData(false));
  }, [refreshKey]);

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <BackupReminderBanner runExport={performCombinedScheduleBackup} />
        <FolderBackupCard />
      </div>
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="w-full"
      >
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <TabsList className="flex w-full sm:w-auto max-w-[500px] items-center">
            <TabsTrigger value="schedule" className="gap-2 cursor-pointer">
              {tTimetable("title") || "Schedule Management"}
            </TabsTrigger>
            <TabsTrigger value="attendance" className="gap-2 cursor-pointer">
              {tAttendance("title") || "Attendance Register"}
            </TabsTrigger>
            <CacheStatusDot href={`${base}/schedule`} />
          </TabsList>

          <div className="flex hover:cursor-pointer items-center gap-2">
            {!hasRealData && (
              <Button
                variant="outline"
                size="sm"
                disabled={isSeedingDemo}
                onClick={handleDemoButtonClick}
                className="gap-1.5 rounded-full border-amber-500/40 bg-amber-500/5 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 cursor-pointer"
              >
                {isSeedingDemo ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 text-amber-500" />
                )}
                <span className="hidden sm:inline">
                  {isSeedingDemo ? tAttendance("demoLoading") : tAttendance("demoBtn")}
                </span>
              </Button>
            )}

            <Dialog
              onOpenChange={(open) => {
                if (open) {
                  trackTelemetry(
                    "SCHEDULE_TUTORIAL_OPENED",
                    "schedule_tutorial_telemetry_sent",
                  );
                }
              }}
            >
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 rounded-full border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                >
                  <PlayCircle className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {locale === "ar"
                      ? "فيديو الشرح"
                      : locale === "fr"
                        ? "Tutoriel"
                        : "Tutorial"}
                  </span>
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-3xl p-4 sm:p-6">
                <DialogHeader>
                  <DialogTitle>
                    {locale === "ar"
                      ? "شرح استخدام جدول الحصص والحضور"
                      : locale === "fr"
                        ? "Tutoriel d'utilisation"
                        : "How to Use Schedule & Attendance"}
                  </DialogTitle>
                </DialogHeader>
                <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black">
                  <iframe
                    src="https://www.youtube-nocookie.com/embed/ZtO22OwV7No"
                    title="Schedule & Attendance Tutorial"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="absolute inset-0 w-full h-full border-0"
                  />
                </div>
              </DialogContent>
            </Dialog>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-full cursor-pointer"
              title={tAdmin("howItWorks")}
            >
              <Link href="/schedule/how-it-works">
                <HelpCircle size={16} className="text-blue-500" />
                <span className="hidden sm:inline text-xs font-semibold">
                  {tAdmin("howItWorks")}
                </span>
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push(`/${locale}`)}
              className="gap-1.5 rounded-full hover:bg-white dark:hover:bg-slate-900 shadow-sm border-slate-200 dark:border-slate-800 cursor-pointer"
              title={tManager("home") || "Home"}
            >
              <Home size={16} className="text-slate-600 dark:text-slate-400" />
              <span className="hidden sm:inline text-xs font-semibold">
                {tManager("home") || "Home"}
              </span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              title={theme === "dark" ? "Light Mode" : "Dark Mode"}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
            <LanguageSwitcher />
          </div>
        </div>

        <TabsContent
          value="schedule"
          forceMount
          className={cn("mt-0", activeTab !== "schedule" && "hidden")}
        >
          {hasVisitedSchedule && (
            <FreeTimeTableManagement
              refreshKey={refreshKey}
              onScheduleChangeAction={handleScheduleChange}
            />
          )}
        </TabsContent>

        <TabsContent
          value="attendance"
          forceMount
          className={cn("mt-0", activeTab !== "attendance" && "hidden")}
        >
          {hasVisitedAttendance && <AttendanceModule key={refreshKey} />}
        </TabsContent>
      </Tabs>

      <WelcomeDialog
        open={showWelcome}
        isRtl={locale === "ar"}
        t={tAttendance}
        onLoadDemo={runScheduleDemoSeed}
        isSeedingDemo={isSeedingDemo}
        onConfirm={() => {
          getScheduleDb().open();
          setShowWelcome(false);
          trackTelemetry("SCHEDULE_FIRST_USE", "schedule_first_use_sent");
        }}
        onCancel={() => {
          router.push(`/${locale}`);
        }}
      />

      <AlertDialog open={showDemoConfirm} onOpenChange={setShowDemoConfirm}>
        <AlertDialogContent dir={locale === "ar" ? "rtl" : "ltr"}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {tAttendance("demoConfirmTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {tAttendance("demoConfirmDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSeedingDemo}>
              {tAttendance("demoCancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isSeedingDemo}
              onClick={runScheduleDemoSeed}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {tAttendance("demoConfirmAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PublicFooter />
    </div>
  );
}

export default function SchedulePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <SchedulePageContent />
    </Suspense>
  );
}
