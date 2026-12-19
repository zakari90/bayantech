"use client";

import { AdminRegistrationDialog } from "@/components/centermanagementcomponents/freeinUse/admin-registration-dialog";
import LanguageSwitcher from "@/components/centermanagementcomponents/freeinUse/LanguageSwitcher";
import { ModeToggle } from "@/components/centermanagementcomponents/freeinUse/ModeToggle";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/freelib/context/freeauthContext";
import { loginWithRole } from "@/freelib/actionsClient";
import { cn } from "@/freelib/utils";
import { Role, isDatabaseCreated } from "@/freelib/dexie/dbSchema";
import { userActions } from "@/freelib/dexie/freedexieaction";
import {
  DEMO_ADMIN_USER,
  hasRealCenterData,
  hasRealScheduleData,
  seedCenterDemoData,
} from "@/freelib/seedDemoData";
import { Link } from "@/i18n/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  UserCog,
} from "lucide-react";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";

interface LoginFormProps extends React.ComponentProps<"div"> {}

// Type guard to check if state is an error
function isErrorState(
  state: Awaited<ReturnType<typeof loginWithRole>> | undefined,
): state is Extract<
  Awaited<ReturnType<typeof loginWithRole>>,
  { success: false }
> {
  return state !== undefined && !state.success;
}

export function LoginForm({ className, ...props }: LoginFormProps) {
  const t = useTranslations("login");
  const locale = useLocale();
  const isRtl = locale === "ar";
  const { login, user, isLoading: authLoading } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [state, action, isPending] = useActionState(loginWithRole, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [isRegisterDialogOpen, setIsRegisterDialogOpen] = useState(false);
  const [hasAdmin, setHasAdmin] = useState<boolean | null>(null);
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [isSeedingDemo, setIsSeedingDemo] = useState(false);
  const [showDemoCredentials, setShowDemoCredentials] = useState(false);

  // Check if admin exists on mount — only touch DB if it already exists.
  // Demo credentials are shown only when the demo admin exists and no real
  // center/schedule data has been added.
  useEffect(() => {
    let cancelled = false;
    setCheckingAdmin(true);
    isDatabaseCreated()
      .then(async (exists) => {
        if (!exists) {
          // DB doesn't exist yet — no admin for sure
          if (!cancelled) {
            setHasAdmin(false);
            setShowDemoCredentials(false);
          }
          return;
        }
        // DB exists, check for admin user and real data
        const [users, hasCenter, hasSchedule] = await Promise.all([
          userActions.getAll(),
          hasRealCenterData(),
          hasRealScheduleData(),
        ]);
        if (cancelled) return;
        const hasAdminUser = users.some((u) => u.role === Role.ADMIN);
        const hasDemoAdmin = users.some((u) => u.id === DEMO_ADMIN_USER.id);
        setHasAdmin(hasAdminUser);
        setShowDemoCredentials(
          hasDemoAdmin && !(hasCenter || hasSchedule),
        );
      })
      .catch((error) => {
        console.error("Failed to check admin existence:", error);
        if (!cancelled) {
          setHasAdmin(null);
          setShowDemoCredentials(false);
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const errorState = isErrorState(state) ? state : null;

  useEffect(() => {
    if (!authLoading && user?.role === Role.ADMIN) {
      window.location.href = `/${locale}/admin`;
    }
  }, [authLoading, user, locale]);

  useEffect(() => {
    if (state?.success && state?.data?.user) {
      const redirectAfterLogin = async () => {
        await login(state.data.user);
        window.location.href = `/${locale}/admin`;
      };
      redirectAfterLogin();
    }
  }, [state, login, locale]);

  const fillDemoCredentials = () => {
    const form = formRef.current;
    if (!form) return;
    const emailInput = form.querySelector<HTMLInputElement>(
      'input[name="email"]',
    );
    const passwordInput = form.querySelector<HTMLInputElement>(
      'input[name="password"]',
    );
    if (emailInput) {
      emailInput.value = DEMO_ADMIN_USER.email;
      emailInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (passwordInput) {
      passwordInput.value = DEMO_ADMIN_USER.password;
      passwordInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
  };

  const handleRegistrationSuccess = () => {
    setHasAdmin(true);
  };

  const handleLoadDemoCenter = async () => {
    setIsSeedingDemo(true);
    try {
      const { admin } = await seedCenterDemoData(locale);
      await login(admin);
      toast.success(t("demoSuccess"));
      window.location.href = `/${locale}/admin`;
    } catch (error) {
      console.error("Failed to load demo center:", error);
      toast.error(t("demoError"));
      setIsSeedingDemo(false);
    }
  };

  const isRedirecting = !authLoading && user?.role === Role.ADMIN;
  const isInitializing = authLoading || checkingAdmin || hasAdmin === null;
  const isFormBusy = isPending || Boolean(state?.success) || isSeedingDemo;

  return (
    <div
      className={cn("flex flex-col gap-4", className)}
      dir={isRtl ? "rtl" : "ltr"}
      {...props}
    >
      <div>
        <Card className="border-border/60 shadow-xl backdrop-blur-xl bg-white/90 dark:bg-slate-900/90 overflow-hidden">
          <div className="h-1.5 w-full bg-linear-to-r from-indigo-500 via-blue-500 to-indigo-500" />
          <CardHeader className="space-y-2 pb-4 text-center sm:pb-6">
            <div className="flex flex-col items-center gap-2">
              <div className="rounded-full bg-indigo-500/10 p-2.5 text-indigo-600 dark:text-indigo-400">
                <UserCog className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-bold tracking-tight">{t("title")}</h1>
              <p className="text-xs text-muted-foreground max-w-[220px] mx-auto leading-relaxed">
                {t("adminOptionDescription")}
              </p>
            </div>
          </CardHeader>

          <CardContent className="space-y-6 px-6 pb-6">
            {isInitializing || isRedirecting ? (
              <div className="space-y-4 py-4">
                {isRedirecting ? (
                  <div className="flex flex-col items-center justify-center gap-3 py-8">
                    <Loader2 className="h-7 w-7 animate-spin text-indigo-600 dark:text-indigo-400" />
                    <p className="text-xs font-medium text-muted-foreground">
                      {t("successMessage")}
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <div className="h-4 w-20 rounded bg-muted animate-pulse" />
                      <div className="h-11 w-full rounded-md bg-muted animate-pulse" />
                    </div>
                    <div className="space-y-2">
                      <div className="h-4 w-24 rounded bg-muted animate-pulse" />
                      <div className="h-11 w-full rounded-md bg-muted animate-pulse" />
                    </div>
                    <div className="h-11 w-full rounded-md bg-muted animate-pulse mt-2" />
                  </>
                )}
              </div>
            ) : (
              <form ref={formRef} action={action} className="space-y-5">
                <input type="hidden" name="role" value="admin" />

                <div className="space-y-4">
                  {state?.success && (
                    <Alert
                      className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300"
                      aria-live="polite"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <AlertDescription className="text-xs sm:text-sm font-medium ms-2">
                        {t("successMessage")}
                      </AlertDescription>
                    </Alert>
                  )}

                  {errorState?.error?.message && (
                    <Alert variant="destructive" aria-live="assertive">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <AlertDescription className="text-xs sm:text-sm font-medium ms-2">
                        {errorState.error.message}
                      </AlertDescription>
                    </Alert>
                  )}

                  {hasAdmin === false && (
                    <Alert className="border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-300">
                      <Info className="h-4 w-4 shrink-0" />
                      <AlertDescription className="text-xs sm:text-sm font-medium ms-2">
                        {t("noAdminExists") ||
                          "No admin account exists. Please register an admin account first."}
                      </AlertDescription>
                    </Alert>
                  )}
                </div>

                {hasAdmin === false ? (
                  <div className="space-y-3">
                    <Button
                      type="button"
                      onClick={() => setIsRegisterDialogOpen(true)}
                      disabled={isSeedingDemo}
                      className="w-full h-11 text-sm font-medium cursor-pointer"
                    >
                      <UserCog className="me-2 h-4 w-4 shrink-0" />
                      {t("registerAdminButton") || "Register Admin Account"}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleLoadDemoCenter}
                      disabled={isSeedingDemo}
                      className="w-full h-11 text-sm font-medium border-amber-500/40 bg-amber-500/5 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15 cursor-pointer"
                    >
                      {isSeedingDemo ? (
                        <Loader2 className="me-2 h-4 w-4 animate-spin shrink-0" />
                      ) : (
                        <Sparkles className="me-2 h-4 w-4 shrink-0 text-amber-500" />
                      )}
                      {isSeedingDemo ? t("demoLoading") : t("demoBtn")}
                    </Button>
                  </div>
                ) : (
                  <>
                    {showDemoCredentials && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-xs space-y-1.5">
                      <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                        <KeyRound className="h-3.5 w-3.5 shrink-0" />
                        <span>{t("demoCredentialsTitle")}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">
                          {t("demoCredentialsEmail")}
                        </span>
                        <code className="font-mono font-semibold text-[11px]">
                          {DEMO_ADMIN_USER.email}
                        </code>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">
                          {t("demoCredentialsPassword")}
                        </span>
                        <code className="font-mono font-semibold text-[11px]">
                          {DEMO_ADMIN_USER.password}
                        </code>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={fillDemoCredentials}
                        disabled={isFormBusy}
                        className="w-full h-8 text-xs mt-1 border-amber-500/40 bg-background/60 hover:bg-amber-500/10 cursor-pointer"
                      >
                        {t("demoCredentialsFill")}
                      </Button>
                    </div>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="email" className="text-sm font-semibold">
                        {t("email.label")}
                      </Label>
                      <div className="relative group">
                        <Mail className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-foreground transition-colors pointer-events-none" />
                        <Input
                          id="email"
                          name="email"
                          type="email"
                          placeholder={t("email.placeholder")}
                          className={cn(
                            "ps-9 h-11 w-full transition-colors",
                            errorState?.error?.field === "email" &&
                              "border-destructive focus-visible:ring-destructive",
                          )}
                          required
                          disabled={isFormBusy}
                          autoComplete="email"
                          autoFocus
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label
                          htmlFor="password"
                          className="text-sm font-semibold"
                        >
                          {t("password.label")}
                        </Label>
                      </div>
                      <div className="relative group">
                        <Lock className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-foreground transition-colors pointer-events-none" />
                        <Input
                          id="password"
                          name="password"
                          type={showPassword ? "text" : "password"}
                          placeholder={t("password.placeholder")}
                          className={cn(
                            "ps-9 pe-10 h-11 w-full transition-colors",
                            errorState?.error?.field === "password" &&
                              "border-destructive focus-visible:ring-destructive",
                          )}
                          required
                          disabled={isFormBusy}
                          autoComplete="current-password"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors focus:outline-none z-10"
                          disabled={isFormBusy}
                          tabIndex={-1}
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <Button
                      type="submit"
                      className="w-full h-11 text-sm font-medium mt-2 cursor-pointer"
                      disabled={isFormBusy}
                    >
                      {isFormBusy ? (
                        <>
                          <Loader2 className="me-2 h-4 w-4 animate-spin shrink-0" />
                          {t("submitting")}
                        </>
                      ) : (
                        t("submit")
                      )}
                    </Button>

                    <p className="text-[11px] text-center text-muted-foreground leading-relaxed px-2">
                      {t("terms")}{" "}
                      <button
                        type="button"
                        onClick={() => setIsTermsOpen(true)}
                        className="text-primary hover:underline underline-offset-2 font-medium transition-colors"
                      >
                        {t("termsOfService")}
                      </button>{" "}
                      {t("and")}{" "}
                      <button
                        type="button"
                        onClick={() => setIsPrivacyOpen(true)}
                        className="text-primary hover:underline underline-offset-2 font-medium transition-colors"
                      >
                        {t("privacyPolicy")}
                      </button>
                    </p>
                  </>
                )}
              </form>
            )}

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <Link
                href="/free"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                {isRtl ? (
                  <ArrowRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowLeft className="h-3.5 w-3.5" />
                )}
                <span>{t("backToHome")}</span>
              </Link>
              <div className="flex items-center gap-2">
                <ModeToggle />
                <LanguageSwitcher />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      <Dialog open={isPrivacyOpen} onOpenChange={setIsPrivacyOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("privacyDialogTitle")}</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground pt-2">
              {t("privacyDialogContent")}
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
      <Dialog open={isTermsOpen} onOpenChange={setIsTermsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("termsDialogTitle")}</DialogTitle>
            <DialogDescription asChild>
              <div className="text-sm text-muted-foreground space-y-3 pt-2">
                <p>{t("termsDialogOwnership")}</p>
                <p>{t("termsDialogRestrictions")}</p>
                <p>{t("termsDialogConsent")}</p>
              </div>
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
      <AdminRegistrationDialog
        open={isRegisterDialogOpen}
        onOpenChange={setIsRegisterDialogOpen}
        onSuccess={handleRegistrationSuccess}
      />
    </div>
  );
}
