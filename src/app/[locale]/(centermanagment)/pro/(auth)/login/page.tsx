// src/app/[locale]/(auth)/login/page.tsx
import { LoginForm } from "@/components/centermanagementcomponents/login-form";
import OfflineNotificationBanner from "@/components/centermanagementcomponents/offline-notification-banner";

// Disable static generation for this page since it uses client-side auth
export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <div className="flex w-full items-center justify-center">
      <OfflineNotificationBanner />

      <div className="w-full max-w-sm">
        <LoginForm />
      </div>
    </div>
  );
}
