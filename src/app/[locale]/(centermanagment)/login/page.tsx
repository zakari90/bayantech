import { LoginForm } from "@/components/centermanagementcomponents/freeinUse/login-form";
import { AuthProvider } from "@/freelib/context/freeauthContext";

export default function LoginPage() {
  return (
    <AuthProvider>
      <div className="flex min-h-svh w-full items-center justify-center bg-linear-to-br from-indigo-50/50 via-white to-blue-50/50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 p-4">
        <div className="w-full max-w-sm">
          <LoginForm />
        </div>
      </div>
    </AuthProvider>
  );
}
