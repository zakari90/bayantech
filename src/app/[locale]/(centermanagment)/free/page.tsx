"use client";

import { useEffect, useState } from "react";
import Lottie from "lottie-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { toast } from "sonner";

import { Card } from "@/components/ui/card";
import {
  ArrowLeft,
  ArrowRight,
  Database,
  HelpCircle,
  History,
  Home,
  Loader2,
  PlayCircle,
  Sparkles,
  Star,
  WifiOff,
} from "lucide-react";

import LanguageSwitcher from "@/components/centermanagementcomponents/freeinUse/LanguageSwitcher";
import { ModeToggle } from "@/components/centermanagementcomponents/freeinUse/ModeToggle";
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
import {
  hasRealCenterData,
  hasRealScheduleData,
  seedCenterDemoData,
} from "@/freelib/seedDemoData";
import starAnimation from "../../../../../public/Star.json";

export default function FreeVersionIntro() {
  const locale = useLocale();
  const isRtl = locale === "ar";
  const t = useTranslations("freeIntro");
  const tMarketing = useTranslations("marketing");
  const tAdmin = useTranslations("AdminLayout");
  const [isSeedingDemo, setIsSeedingDemo] = useState(false);
  const [showOverwriteConfirm, setShowOverwriteConfirm] = useState(false);
  // Default hidden until we know whether real data exists, so the demo
  // button never flashes for users who already have real records.
  const [canLoadDemo, setCanLoadDemo] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([hasRealCenterData(), hasRealScheduleData()])
      .then(([hasCenter, hasSchedule]) => {
        if (!cancelled) setCanLoadDemo(!(hasCenter || hasSchedule));
      })
      .catch(() => {
        if (!cancelled) setCanLoadDemo(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const runDemoSeed = async () => {
    setIsSeedingDemo(true);
    try {
      await seedCenterDemoData(locale);
      toast.success(t("demoSuccess"));
      window.location.href = `/${locale}/admin`;
    } catch (error) {
      console.error("Failed to seed center demo data:", error);
      toast.error(t("demoError"));
      setIsSeedingDemo(false);
    }
  };

  const handleTryDemo = async () => {
    try {
      const [hasCenter, hasSchedule] = await Promise.all([
        hasRealCenterData(),
        hasRealScheduleData(),
      ]);
      if (hasCenter || hasSchedule) {
        setShowOverwriteConfirm(true);
        return;
      }
      await runDemoSeed();
    } catch (error) {
      console.error("Failed to check existing center data:", error);
      toast.error(t("demoError"));
    }
  };

  const features = [
    {
      title: t("feature1Title"),
      desc: t("feature1Desc"),
      icon: <Database className="w-6 h-6 text-indigo-500" />,
      color: "bg-indigo-500/10 border-indigo-500/20",
    },
    {
      title: t("feature2Title"),
      desc: t("feature2Desc"),
      icon: <WifiOff className="w-6 h-6 text-emerald-500" />,
      color: "bg-emerald-500/10 border-emerald-500/20",
    },
    {
      title: t("feature3Title"),
      desc: t("feature3Desc"),
      icon: <History className="w-6 h-6 text-purple-500" />,
      color: "bg-purple-500/10 border-purple-500/20",
    },
  ];


  return (
    <div
      className="flex min-h-svh w-full flex-col bg-linear-to-br from-indigo-50/50 via-white to-blue-50/50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950"
      dir={isRtl ? "rtl" : "ltr"}
    >
      {/* Decorative Background Elements */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[40vw] h-[40vw] rounded-full bg-indigo-500/10 mix-blend-multiply blur-[100px] animate-pulse"></div>
        <div
          className="absolute bottom-[-10%] right-[-10%] w-[40vw] h-[40vw] rounded-full bg-blue-500/10 mix-blend-multiply blur-[100px] animate-pulse"
          style={{ animationDelay: "2s" }}
        ></div>
      </div>

      <div className="flex-1 w-full flex items-center justify-center p-4 sm:p-8 pb-12 sm:pb-16 relative z-10">
        <div className="w-full max-w-4xl animate-fade-in-up">
        {/* Header Controls */}
        <div className="flex justify-between items-center w-full mb-6 px-2">
          <div className="flex items-center gap-2 sm:gap-3">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-full bg-white/80 dark:bg-slate-900/80 border-border/60"
            >
              <Link href="/">
                <Home className="w-4 h-4" />
                <span className="hidden sm:inline">{tMarketing("navHome")}</span>
              </Link>
            </Button>
            <ModeToggle />
            <LanguageSwitcher />
          </div>
          <div className="flex items-center gap-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            <Lottie
              animationData={starAnimation}
              loop={true}
              autoplay={true}
              className="w-5 h-5"
            />
            v1.0 Local Edition
          </div>
        </div>

        {/* Main Card */}
        <Card className="py-0 gap-0 border-border/40 shadow-2xl backdrop-blur-xl bg-white/80 dark:bg-slate-900/80 overflow-hidden ring-1 ring-white/20 dark:ring-white/10">
          <div className="h-2 w-full bg-linear-to-r from-indigo-500 via-blue-500 to-indigo-500"></div>

          <div className="grid lg:grid-cols-2 gap-0">
            {/* Left Side: Title & Description */}
            <div className="p-8 sm:p-12 flex flex-col justify-center border-b lg:border-b-0 lg:border-e border-border/50">
              <div className="space-y-6">
                <div>
                  <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight mb-3">
                    {t("title")}
                  </h1>
                </div>

                <p className="text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t("description")}
                </p>

                <div className="pt-4 border-t border-border/50">
                  <Button
                    asChild
                    className="hover:cursor-pointer w-full h-14 text-lg font-bold rounded-2xl shadow-[0_8px_30px_rgb(79,70,229,0.2)] hover:shadow-[0_8px_30px_rgb(79,70,229,0.3)] hover:-translate-y-0.5 transition-all duration-300 bg-indigo-600 hover:bg-indigo-700 text-white group"
                  >
                    <Link href="/login" prefetch={true}>
                      <span>{t("btn")}</span>
                      <div className="bg-white/20 p-1.5 rounded-full ml-3 group-hover:scale-110 transition-transform duration-300 rtl:mr-3 rtl:ml-0">
                        {isRtl ? (
                          <ArrowLeft size={18} strokeWidth={3} />
                        ) : (
                          <ArrowRight size={18} strokeWidth={3} />
                        )}
                      </div>
                    </Link>
                  </Button>

                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {canLoadDemo && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSeedingDemo}
                        onClick={handleTryDemo}
                        className="w-full h-11 rounded-xl gap-2 border-amber-500/40 bg-amber-500/5 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15 cursor-pointer font-semibold text-xs sm:text-sm"
                      >
                        {isSeedingDemo ? (
                          <Loader2 size={16} className="animate-spin shrink-0" />
                        ) : (
                          <Sparkles size={16} className="text-amber-500 shrink-0" />
                        )}
                        <span className="truncate">
                          {isSeedingDemo ? t("demoLoading") : t("demoBtn")}
                        </span>
                      </Button>
                    )}

                    <Dialog>
                      <DialogTrigger asChild>
                        <Button
                          variant="outline"
                          className="w-full h-11 rounded-xl gap-2 border-indigo-200 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer font-semibold text-xs sm:text-sm"
                        >
                          <PlayCircle size={16} className="shrink-0" />
                          <span className="truncate">
                            {locale === "ar"
                              ? "شاهد فيديو الشرح"
                              : locale === "fr"
                                ? "Voir le tutoriel vidéo"
                                : "Watch Video Tutorial"}
                          </span>
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="sm:max-w-3xl p-4 sm:p-6">
                        <DialogHeader>
                          <DialogTitle>
                            {locale === "ar"
                              ? "شرح نظام إدارة المركز المجاني"
                              : locale === "fr"
                                ? "Tutoriel : Gestion de Centre Gratuite"
                                : "Free Center Management Tutorial"}
                          </DialogTitle>
                        </DialogHeader>
                        <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black">
                          <iframe
                            src="https://www.youtube-nocookie.com/embed/_hgA75Qfnuw"
                            title="Free Center Management Tutorial"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="absolute inset-0 w-full h-full border-0"
                          />
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>

                  <Button
                    asChild
                    variant="ghost"
                    className="mt-2.5 w-full h-10 rounded-xl gap-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-semibold text-xs sm:text-sm"
                  >
                    <Link href="/how-it-works">
                      <HelpCircle size={16} className="text-blue-500 shrink-0" />
                      <span>{tAdmin("howItWorks")}</span>
                    </Link>
                  </Button>

                  <div className="mt-4 flex items-center justify-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-medium">
                    <Star size={14} className="fill-current shrink-0" />
                    <span>{t("bookmarkInfo")}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Side: Features Grid */}
            <div className="p-8 sm:p-12 bg-slate-50/50 dark:bg-slate-950/50 flex items-center">
              <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-4 w-full">
                {features.map((feature, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-4 p-5 rounded-2xl border border-border/40 bg-white/50 dark:bg-slate-900/50 hover:bg-white dark:hover:bg-slate-800 transition-all duration-300 hover:shadow-lg hover:shadow-indigo-500/5 group"
                    style={{ animationDelay: `${index * 100}ms` }}
                  >
                    <div
                      className={`shrink-0 self-start p-3 rounded-xl border ${feature.color} group-hover:scale-110 transition-transform duration-300`}
                    >
                      {feature.icon}
                    </div>
                    <div className="space-y-1.5 mt-0.5">
                      <h3 className="font-bold text-slate-800 dark:text-slate-100 leading-none">
                        {feature.title}
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 leading-snug">
                        {feature.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>
        </div>
      </div>
      <AlertDialog
        open={showOverwriteConfirm}
        onOpenChange={setShowOverwriteConfirm}
      >
        <AlertDialogContent dir={isRtl ? "rtl" : "ltr"}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("demoConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("demoConfirmDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSeedingDemo}>
              {t("demoCancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isSeedingDemo}
              onClick={() => {
                setShowOverwriteConfirm(false);
                runDemoSeed();
              }}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {t("demoConfirmAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <div className="relative z-10 w-full">
        <PublicFooter />
      </div>
    </div>
  );
}
