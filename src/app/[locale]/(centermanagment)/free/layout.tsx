"use client";

import { AuthLoadingScreen } from "@/components/centermanagementcomponents/freeinUse/auth-loading-screen";
import { AuthProvider, useAuth } from "@/freelib/context/freeauthContext";
import { useLocale } from "next-intl";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Role } from "@/freelib/dexie/dbSchema";

function AuthLayoutInner({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    // Only redirect after component has mounted and auth is loaded
    if (!mounted || isLoading) return;

    if (user?.role === Role.ADMIN) {
      if (
        !pathname.startsWith(`/${locale}/admin`) &&
        !pathname.startsWith(`/${locale}/schedule`)
      ) {
        router.push(`/${locale}/admin`);
      }
      return;
    }
  }, [user, isLoading, mounted, router, locale, pathname]);

  // Only show blocking loading state for protected /admin routes.
  // Public pages (/free intro, /login) render immediately without blanking the screen.
  const isProtectedAdminRoute = pathname.includes("/admin");

  if ((!mounted || isLoading) && isProtectedAdminRoute) {
    return <AuthLoadingScreen />;
  }

  return <div className="w-full h-full min-h-svh">{children}</div>;
}

export default function FreeLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AuthProvider>
      <AuthLayoutInner>{children}</AuthLayoutInner>
    </AuthProvider>
  );
}
