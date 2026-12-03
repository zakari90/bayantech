"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useEffect } from "react";
import { Laptop, X } from "lucide-react";

export default function DesktopAppUpsell() {
  const t = useTranslations("upsell");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const [isMinimized, setIsMinimized] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const dismissed = sessionStorage.getItem("desktop-upsell-dismissed");
    if (dismissed) {
      setIsMinimized(true);
    }
  }, []);

  if (!mounted) return null;

  const handleMinimize = () => {
    sessionStorage.setItem("desktop-upsell-dismissed", "true");
    setIsMinimized(true);
  };

  const handleMaximize = () => {
    sessionStorage.removeItem("desktop-upsell-dismissed");
    setIsMinimized(false);
  };

  if (isMinimized) {
    return (
      <button
        type="button"
        onClick={handleMaximize}
        dir={isRtl ? "rtl" : "ltr"}
        className="fixed bottom-20 right-4 md:bottom-5 md:right-6 z-40 bg-linear-to-r from-indigo-900 to-indigo-950 text-white rounded-full p-3 shadow-2xl transition-all hover:scale-105 flex items-center gap-0 hover:gap-2 group border border-indigo-500/30 cursor-pointer"
        aria-label="Expand Desktop App Offer"
      >
        <Laptop className="h-5 w-5 text-indigo-300 shrink-0" />
        <span className="text-xs font-bold max-w-0 overflow-hidden group-hover:max-w-[200px] transition-all duration-300 ease-in-out whitespace-nowrap">
          {t("title")}
        </span>
      </button>
    );
  }

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="fixed bottom-20 md:bottom-4 left-3 right-3 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-[calc(100%-2rem)] md:max-w-2xl z-40 rounded-2xl border border-indigo-500/30 bg-linear-to-r from-indigo-950/95 via-slate-900/95 to-indigo-950/95 backdrop-blur-xl py-2.5 px-3.5 sm:px-4 flex items-center justify-between gap-3 shadow-2xl"
    >
      <div className="flex items-center gap-3 min-w-0 text-start">
        <div className="hidden sm:flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
          <Laptop className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h4 className="font-bold text-white text-xs sm:text-sm leading-tight truncate">
            {t("title")}
          </h4>
          <p className="text-indigo-200/90 text-[11px] sm:text-xs line-clamp-1">
            {t("description")}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <span className="text-white font-bold text-sm sm:text-base hidden sm:inline">
          $49
        </span>
        <button
          type="button"
          onClick={() =>
            window.open(
              `https://wa.me/212754764704?text=${encodeURIComponent(t("message"))}`,
              "_blank",
            )
          }
          className="h-8 px-3.5 bg-white text-indigo-900 hover:bg-indigo-50 font-bold rounded-lg shadow-sm transition-all hover:scale-[1.02] cursor-pointer text-xs flex items-center gap-1 whitespace-nowrap"
        >
          <span>{t("buyNow")}</span>
          <span className="sm:hidden font-bold">($49)</span>
        </button>
        <button
          type="button"
          onClick={handleMinimize}
          className="text-indigo-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors p-1.5 cursor-pointer shrink-0"
          aria-label="Minimize"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
