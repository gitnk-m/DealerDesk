import * as React from "react";
import { Outlet, useLocation } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { Menu, AlertTriangle, Lock } from "lucide-react";
import { useAuth } from "@/app/auth";
import { AppSidebar, SidebarContent } from "@/components/layout/AppSidebar";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { NotificationBell } from "@/features/notifications/NotificationBell";

function SubscriptionBanner() {
  const { subscription, dealer, profile } = useAuth();
  if (!dealer) return null;
  const end = format(parseISO(dealer.subscriptionEnd), "dd/MM/yyyy");
  if (subscription === "grace") {
    return (
      <div role="status" className="flex items-center gap-2 bg-destructive px-4 py-2.5 text-sm font-medium text-destructive-foreground sm:px-8">
        <Lock aria-hidden="true" className="size-4 shrink-0" />
        The subscription ended on {end}. DealerDesk is read-only until it is renewed.
      </div>
    );
  }
  if (subscription === "expiring" && profile.role === "admin") {
    return (
      <div role="status" className="flex items-center gap-2 bg-warning px-4 py-2.5 text-sm font-medium text-warning-foreground sm:px-8">
        <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
        Your subscription ends on {end}. Contact DealerDesk to renew.
      </div>
    );
  }
  return null;
}

export function AppLayout() {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const location = useLocation();
  React.useEffect(() => setMenuOpen(false), [location.pathname]);

  return (
    <div className="flex min-h-screen">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Phone and small tablet: top bar with a menu button instead of the sidebar */}
        <header className="sticky top-0 z-30 flex items-center gap-3 bg-sidebar px-4 py-3 md:hidden">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open menu"
            className="text-white hover:bg-sidebar-accent hover:text-white"
            onClick={() => setMenuOpen(true)}
          >
            <Menu aria-hidden="true" />
          </Button>
          <Logo className="text-xl" />
          <NotificationBell className="ml-auto" />
        </header>
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent side="left" className="w-72 border-none p-0 sm:max-w-72" closeClassName="text-white hover:bg-sidebar-accent hover:text-white">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SidebarContent onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>

        <SubscriptionBanner />
        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-7">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
