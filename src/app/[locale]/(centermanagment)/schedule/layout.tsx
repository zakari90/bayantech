import DesktopAppUpsell from "@/components/centermanagementcomponents/freeinUse/DesktopAppUpsell";
import { PersistStorageGuard } from "@/freelib/storage/PersistStorageGuard";
import { ReactNode } from "react";

export default function ScheduleLayout({ children }: { children: ReactNode }) {
  return (
    <div>
      <PersistStorageGuard className="container mx-auto px-4 sm:px-6 pt-4" />
      {children}
      <DesktopAppUpsell />
    </div>
  );
}
