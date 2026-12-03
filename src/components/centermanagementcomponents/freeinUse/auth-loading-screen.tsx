"use client";

import { Loader2, School2Icon } from "lucide-react";

export function AuthLoadingScreen() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center bg-linear-to-br from-indigo-50/50 via-white to-blue-50/50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 p-4">
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-border/50 bg-white/80 dark:bg-slate-900/80 px-8 py-7 shadow-xl backdrop-blur-xl">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400">
          <School2Icon className="h-6 w-6" />
        </div>
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600 dark:text-indigo-400" />
      </div>
    </div>
  );
}
