"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { CacheStatusDot } from "@/components/cache-status-indicator";

export type BottomNavItem = {
  label: string;
  href: string;
  icon: React.ReactNode;
  exact?: boolean;
  highlight?: boolean;
};

interface MobileBottomNavProps {
  items: BottomNavItem[];
  ariaLabel: string;
  moreLabel: string;
  isMoreActive?: boolean;
  moreOpen: boolean;
  onMoreOpenChange: (open: boolean) => void;
  moreSheet?: React.ReactNode;
  dir?: "ltr" | "rtl";
}

export default function MobileBottomNav({
  items,
  ariaLabel,
  moreLabel,
  isMoreActive = false,
  onMoreOpenChange,
  moreSheet,
  dir = "ltr",
}: MobileBottomNavProps) {
  const pathname = usePathname();

  const checkActive = (item: BottomNavItem) => {
    const p = pathname.toLowerCase();
    const target = item.href.toLowerCase();
    if (item.exact) {
      return p === target || p === `${target}/`;
    }
    return p === target || p.startsWith(`${target}/`);
  };

  return (
    <>
      <nav
        aria-label={ariaLabel}
        role="navigation"
        dir={dir}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t bg-background/95 backdrop-blur-lg supports-backdrop-filter:bg-background/85 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(0,0,0,0.05)]"
      >
        <div className="max-w-md mx-auto grid grid-cols-5 h-16 items-center px-1">
          {items.map((item) => {
            const active = checkActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center justify-center h-full py-1 text-center transition-all ${
                  active
                    ? item.highlight
                      ? "text-cyan-600 dark:text-cyan-300 font-bold scale-105"
                      : "text-blue-600 dark:text-cyan-400 font-bold scale-105"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <div
                  className={`relative rounded-xl transition-all ${
                    item.highlight
                      ? active
                        ? "p-1.5 bg-linear-to-tr from-cyan-500 to-blue-600 text-white shadow-md shadow-cyan-500/30"
                        : "p-1.5 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"
                      : active
                        ? "p-1 bg-blue-500/15"
                        : "p-1 bg-transparent"
                  }`}
                >
                  {item.icon}
                  <span className="absolute top-0.5 end-0.5">
                    <CacheStatusDot href={item.href} />
                  </span>
                </div>
                <span className="text-[10px] leading-tight mt-0.5 truncate max-w-[58px]">
                  {item.label}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => onMoreOpenChange(true)}
            className={`flex flex-col items-center justify-center h-full py-1 text-center transition-all cursor-pointer ${
              isMoreActive
                ? "text-blue-600 dark:text-cyan-400 font-bold scale-105"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <div
              className={`p-1 rounded-xl transition-colors ${
                isMoreActive ? "bg-blue-500/15" : "bg-transparent"
              }`}
            >
              <Menu className="h-5 w-5" />
            </div>
            <span className="text-[10px] leading-tight mt-0.5 truncate max-w-[58px]">
              {moreLabel}
            </span>
          </button>
        </div>
      </nav>

      {moreSheet}
    </>
  );
}
