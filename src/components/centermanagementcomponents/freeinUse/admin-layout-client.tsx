"use client";

import LanguageSwitcher from "@/components/centermanagementcomponents/freeinUse/LanguageSwitcher";
import { AppSidebar } from "@/components/centermanagementcomponents/freeinUse/app-sidebar";
import { AuthLoadingScreen } from "@/components/centermanagementcomponents/freeinUse/auth-loading-screen";
import { CacheStatusIndicator } from "@/components/centermanagementcomponents/freeinUse/cache-status-indicator";
import { PersistStorageGuard } from "@/freelib/storage/PersistStorageGuard";
import MobileBottomNav from "@/components/centermanagementcomponents/freeinUse/mobile-bottom-nav";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { useAuth } from "@/freelib/context/freeauthContext";
import { useAutoBackup } from "@/hooks/useAutoBackup";
import { markBackupDone } from "@/freelib/backup/backupStatus";
import { initFolderBackupSync } from "@/freelib/backup/folderBackupScheduler";
import { useAutoBackupToast } from "@/freelib/backup/useAutoBackupToast";
import { useCacheStatusStore } from "@/stores/useCacheStatusStore";
import {
  performFreeAutoBackup,
  performFreeDatabaseExport,
} from "@/utils/backupUtils";
import {
  CalendarDays,
  Database,
  Download,
  FileText,
  HelpCircle,
  Home,
  LayoutGrid,
  LogOut,
  Moon,
  School2Icon,
  ShieldCheck,
  Sun,
  Trash2,
  Users,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";



interface AdminLayoutClientProps {
  children: React.ReactNode;
}

export default function AdminLayoutClient({
  children,
}: AdminLayoutClientProps) {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();
  const t = useTranslations("AdminLayout");
  const t_shared = useTranslations("AllTablesViewer");
  const tNav = useTranslations("NavUser");

  const isArabic = locale === "ar";
  const [mounted, setMounted] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  useEffect(() => {
    useCacheStatusStore.getState().checkAllPages(locale);
  }, [locale]);
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
    initFolderBackupSync();
  }, []);

  useAutoBackupToast();

  useEffect(() => {
    if (!mounted || isLoading) return;

    if (!user) {
      router.push(`/${locale}/login`);
      return;
    }

    if (user.role !== "ADMIN") {
      router.push(`/${locale}/admin`);
      return;
    }
  }, [user, isLoading, mounted, router, locale]);

  const handleLogout = useCallback(async () => {
    await logout();
  }, [logout]);

  const handleAutoSave = async () => {
    try {
      await performFreeAutoBackup();
      markBackupDone();
      toast.success(t_shared("autoSave.savedToast"));
    } catch (error) {
      console.error("Auto-save failed:", error);
    }
  };


  useAutoBackup(handleAutoSave);

  // Removed manual sync function


  if (!mounted || isLoading || !user || user.role !== "ADMIN") {
    return <AuthLoadingScreen />;
  }

  const userData = {
    name: user.name,
    email: user.email,
    avatar: "/school.svg",
    role: user.role,
  };

  const base = `/${locale}`;

  const navItems = [
    {
      title: t("dashboard"),
      url: `${base}/admin`,
      icon: "/dashboard.svg",
    },
    {
      title: t("center"),
      url: `${base}/admin/center`,
      icon: "/school.svg",
    },
    {
      title: t("users"),
      url: `${base}/admin/users`,
      icon: "/manager.svg",
    },
    {
      title: t("receipts"),
      url: `${base}/admin/receipts`,
      icon: "/receipt.svg",
    },
    /* {
      title: t("schedule"),
      url: `${base}/admin/schedule`,
      icon: "/calendar.svg",
    }, */

    {
      title: t("database"),
      url: `${base}/admin/database`,
      icon: "/database.svg",
    },
    {
      title: t("trash"),
      url: `${base}/admin/trash`,
      icon: "/file.svg",
    },
    {
      title: t("howItWorks"),
      url: `${base}/how-it-works`,
      icon: "/globe.svg",
    },
  ];

  return (
    <div className="app-shell">
      <SidebarProvider
        style={
          {
            "--sidebar-width": "calc(var(--spacing) * 56)",
            "--header-height": "calc(var(--spacing) * 12)",
          } as React.CSSProperties
        }
      >
        <AppSidebar
          side={isArabic ? "right" : "left"}
          variant="inset"
          items={navItems}
          user={userData}
        />
        <SidebarInset>
          <header className="sticky top-0 z-40 flex h-14 w-full shrink-0 items-center justify-between border-b bg-background/95 backdrop-blur-md supports-backdrop-filter:bg-background/80 px-3 sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="hidden md:flex items-center gap-2">
                <SidebarTrigger className="-ml-1" />
                <Separator orientation="vertical" className="mx-1 h-4" />
              </div>

              {/* Mobile Brand matching WaterTopNav */}
              <Link
                href={`${base}/admin`}
                className="flex md:hidden items-center gap-2 min-w-0 group"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-cyan-500 to-blue-600 text-white shadow-sm shadow-blue-500/20 group-hover:scale-105 transition-transform">
                  <School2Icon className="h-5 w-5" />
                </div>
                <div className="truncate">
                  <h1 className="text-sm font-bold text-foreground leading-tight truncate">
                    {userData.name}
                  </h1>
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium text-[10px]">
                      {t("offlinePwa")}
                    </span>
                  </p>
                </div>
              </Link>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <CacheStatusIndicator isSyncing={false} />
              <LanguageSwitcher />
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-lg cursor-pointer"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                title={theme === "dark" ? "Light Mode" : "Dark Mode"}
              >
                <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0 text-muted-foreground" />
                <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100 text-muted-foreground" />
                <span className="sr-only">Toggle theme</span>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden h-8 w-8 rounded-lg text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                onClick={handleLogout}
                title={tNav("logout")}
              >
                <LogOut className="h-4 w-4" />
                <span className="sr-only">{tNav("logout")}</span>
              </Button>
            </div>
          </header>
          <main className="app-content flex-1 overflow-auto pb-24 md:pb-6">
            <PersistStorageGuard className="container mx-auto px-4 sm:px-6 pt-4" />
            {children}
          </main>
        </SidebarInset>

        <MobileBottomNav
          dir={isArabic ? "rtl" : "ltr"}
          ariaLabel={t("dashboard")}
          moreLabel={t("more")}
          moreOpen={moreOpen}
          onMoreOpenChange={setMoreOpen}
          isMoreActive={
            pathname.includes("/admin/database") ||
            pathname.includes("/admin/trash") ||
            pathname.includes("/schedule") ||
            pathname.includes("/how-it-works")
          }
          items={[
            {
              label: t("dashboard"),
              href: `${base}/admin`,
              icon: <Home className="h-5 w-5" />,
              exact: true,
            },
            {
              label: t("center"),
              href: `${base}/admin/center`,
              icon: <LayoutGrid className="h-5 w-5" />,
            },
            {
              label: t("receipts"),
              href: `${base}/admin/receipts`,
              icon: <FileText className="h-5 w-5" />,
              highlight: true,
            },
            {
              label: t("users"),
              href: `${base}/admin/users`,
              icon: <Users className="h-5 w-5" />,
            },
          ]}
          moreSheet={
            <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
              <SheetContent
                side={isArabic ? "right" : "left"}
                dir={isArabic ? "rtl" : "ltr"}
                className="w-80 sm:w-96 p-0 flex flex-col justify-between"
              >
                <div className="p-6">
                  <SheetHeader className="text-start pb-4 border-b">
                    <SheetTitle className="text-lg font-bold flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-cyan-500" />
                      {t("moreTitle")}
                    </SheetTitle>
                    <SheetDescription className="text-xs">
                      {t("moreDescription")}
                    </SheetDescription>
                  </SheetHeader>

                  <div className="py-4 space-y-2">
                    <Link
                      href={`${base}/admin/database`}
                      onClick={() => setMoreOpen(false)}
                      className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted/80 transition-colors border border-transparent hover:border-border text-foreground"
                    >
                      <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                        <Database className="h-5 w-5" />
                      </div>
                      <div className="flex-1 text-start">
                        <div className="text-sm font-semibold">
                          {t("database")}
                        </div>
                      </div>
                    </Link>

                    <Link
                      href={`${base}/admin/trash`}
                      onClick={() => setMoreOpen(false)}
                      className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted/80 transition-colors border border-transparent hover:border-border text-foreground"
                    >
                      <div className="p-2 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                        <Trash2 className="h-5 w-5" />
                      </div>
                      <div className="flex-1 text-start">
                        <div className="text-sm font-semibold">
                          {t("trash")}
                        </div>
                      </div>
                    </Link>

                    <Link
                      href={`${base}/schedule`}
                      onClick={() => setMoreOpen(false)}
                      className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted/80 transition-colors border border-transparent hover:border-border text-foreground"
                    >
                      <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        <CalendarDays className="h-5 w-5" />
                      </div>
                      <div className="flex-1 text-start">
                        <div className="text-sm font-semibold">
                          {t("schedule")}
                        </div>
                      </div>
                    </Link>

                    <Link
                      href={`${base}/how-it-works`}
                      onClick={() => setMoreOpen(false)}
                      className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted/80 transition-colors border border-transparent hover:border-border text-foreground"
                    >
                      <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                        <HelpCircle className="h-5 w-5" />
                      </div>
                      <div className="flex-1 text-start">
                        <div className="text-sm font-semibold">
                          {t("howItWorks")}
                        </div>
                      </div>
                    </Link>
                  </div>

                  <div className="pt-2 border-t space-y-2">
                    <Button
                      variant="outline"
                      className="w-full justify-start gap-2.5 h-11 rounded-xl text-xs font-medium cursor-pointer"
                      disabled={isExportingBackup}
                      onClick={async () => {
                        setIsExportingBackup(true);
                        try {
                          const exported = await performFreeDatabaseExport();
                          if (!exported) return;
                          markBackupDone("manual");
                          toast.success(t_shared("toast.exportSuccess"));
                          setMoreOpen(false);
                        } catch {
                          toast.error(t_shared("toast.exportError"));
                        } finally {
                          setIsExportingBackup(false);
                        }
                      }}
                    >
                      <Download className="h-4 w-4 text-cyan-600" />
                      <span>{t_shared("exportButton.default")}</span>
                    </Button>

                    <Button
                      variant="ghost"
                      className="w-full justify-start gap-2.5 h-11 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      onClick={handleLogout}
                    >
                      <LogOut className="h-4 w-4" />
                      <span>{tNav("logout")}</span>
                    </Button>
                  </div>
                </div>

                <div className="p-4 border-t bg-muted/30 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground font-medium">
                    <ShieldCheck className="h-4 w-4 text-emerald-500" />
                    <span>{t("offlinePwa")}</span>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          }
        />
      </SidebarProvider>
    </div>
  );
}
