import * as React from "react";

import { NavMain } from "@/components/centermanagementcomponents/freeinUse/nav-main";
import { NavUser } from "@/components/centermanagementcomponents/freeinUse/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { CacheStatusDot } from "@/components/cache-status-indicator";
import { Link } from "@/i18n/navigation";
import { School2Icon } from "lucide-react";

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  items: {
    title: string;
    url: string;
    icon?: string;
  }[];
  user: {
    name: string;
    email: string;
    avatar: string;
    role: string;
  };
}

export function AppSidebar({ items, user, ...props }: AppSidebarProps) {
  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              className="data-[slot=sidebar-menu-button]:p-1.5!"
            >
              <Link href="/">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                    <School2Icon className="size-5! text-primary" />
                  </div>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={items} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  );
}
