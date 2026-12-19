"use client";

import Lottie from "lottie-react";
import starAnimation from "../../../../../../../public/Star.json";

import { Button } from "@/components/ui/button";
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
import {
  Sparkles,
  Users,
  ShieldCheck,
  WifiOff,
  Database,
  Info,
  Star,
  RefreshCw,
  Loader2,
} from "lucide-react";

interface WelcomeDialogProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onLoadDemo?: () => void;
  isSeedingDemo?: boolean;
  isRtl: boolean;
  t: any;
}

export function WelcomeDialog({
  open,
  onConfirm,
  onCancel,
  onLoadDemo,
  isSeedingDemo = false,
  isRtl,
  t,
}: WelcomeDialogProps) {
  const handleConfirm = () => {
    onConfirm();
  };

  const handleCancel = () => {
    onCancel();
  };

  return (
    <AlertDialog open={open}>
      <AlertDialogContent
        dir={isRtl ? "rtl" : "ltr"}
        className="max-w-md max-h-[90dvh] flex flex-col overflow-hidden p-4 sm:p-6 gap-3 sm:gap-4"
      >
        <AlertDialogHeader className="gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center justify-center mb-1 sm:mb-4">
            <div className="w-14 h-14 sm:w-24 sm:h-24 flex items-center justify-center">
              <Lottie
                animationData={starAnimation}
                loop={true}
                autoplay={true}
              />
            </div>
          </div>
          <AlertDialogTitle className="text-xl sm:text-2xl text-center font-black">
            {t("welcome_title")}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-center text-xs sm:text-sm">
            {t("welcome_desc")}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto py-2 sm:py-4 space-y-3 sm:space-y-4">
          <div className="bg-slate-50 dark:bg-slate-900/50 p-3 sm:p-4 rounded-lg flex items-start gap-3">
            <div className="mt-0.5 text-indigo-600">
              <Users size={16} />
            </div>
            <div className="text-[11px] text-slate-500 leading-relaxed">
              {t("welcome_later_names")}
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t dark:border-slate-800">
            <p className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-2">
              <Info size={12} />
              {t("welcome_privacy_title")}
            </p>

            <div className="grid grid-cols-1 gap-2">
              <div className="flex items-center gap-3 p-2 rounded-md bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400">
                <Database size={14} className="shrink-0" />
                <span className="text-[10px] font-medium leading-tight">
                  {t("welcome_data_local")}
                </span>
              </div>

              <div className="flex items-center gap-3 p-2 rounded-md bg-amber-50/50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400">
                <ShieldCheck size={14} className="shrink-0" />
                <span className="text-[10px] font-medium leading-tight">
                  {t("welcome_dont_clear_cache")}
                </span>
              </div>

              <div className="flex items-center gap-3 p-2 rounded-md bg-blue-50/50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-400">
                <WifiOff size={14} className="shrink-0" />
                <span className="text-[10px] font-medium leading-tight">
                  {t("welcome_works_offline")}
                </span>
              </div>
              <div className="flex items-center gap-3 p-2 rounded-md bg-purple-50/50 dark:bg-purple-950/20 text-purple-700 dark:text-purple-400">
                <RefreshCw size={14} className="shrink-0" />
                <span className="text-[10px] font-medium leading-tight">
                  {t("welcome_auto_backup")}
                </span>
              </div>
              <div className="flex items-center gap-3 p-2 rounded-md bg-yellow-50/50 dark:bg-yellow-950/20 text-yellow-700 dark:text-yellow-400">
                <Star size={14} className="shrink-0" />
                <span className="text-[10px] font-medium leading-tight">
                  {t("welcome_add_favorites")}
                </span>
              </div>
            </div>
          </div>
        </div>

        <AlertDialogFooter className="flex flex-col gap-2 sm:flex-col shrink-0">
          <div className="flex flex-row gap-2 w-full">
            <AlertDialogCancel
              onClick={handleCancel}
              disabled={isSeedingDemo}
              className="flex-1 sm:flex-none sm:w-auto h-10 sm:h-11 mt-0 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold rounded-md transition-all"
            >
              {t("welcome_cancel_btn")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirm}
              disabled={isSeedingDemo}
              className="flex-1 h-10 sm:h-11 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-md transition-all shadow-lg hover:shadow-indigo-500/25"
            >
              {t("welcome_confirm_btn")}
            </AlertDialogAction>
          </div>
          {onLoadDemo && (
            <Button
              type="button"
              variant="outline"
              disabled={isSeedingDemo}
              onClick={onLoadDemo}
              className="w-full h-10 rounded-md border-amber-500/40 bg-amber-500/5 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15 font-semibold text-xs gap-2 cursor-pointer"
            >
              {isSeedingDemo ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Sparkles size={15} className="text-amber-500" />
              )}
              <span>{isSeedingDemo ? t("demoLoading") : t("demoBtn")}</span>
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
