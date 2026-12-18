import { NavLink } from "react-router-dom";
import { LayoutDashboard, Package, CalendarDays, Truck, Users, BarChart3, Settings } from "lucide-react";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/stock", label: "Vehicle stock", icon: Package },
  { to: "/bookings", label: "Sales & bookings", icon: CalendarDays },
  { to: "/deliveries", label: "Deliveries", icon: Truck },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/reports", label: "Reports", icon: BarChart3 },
];

const itemClass = ({ isActive }) =>
  cn(
    "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-brand-orange",
    isActive && "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
  );

export function AppSidebar() {
  return (
    <aside aria-label="Main" className="hidden w-62 shrink-0 flex-col gap-7 bg-sidebar px-4 py-6 md:flex">
      <div className="px-2"><Logo /></div>
      <nav className="flex flex-col gap-1">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === "/"} className={itemClass}>
            <Icon className="size-[18px]" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-1">
        <NavLink to="/settings" className={itemClass}>
          <Settings className="size-[18px]" aria-hidden="true" />
          Settings
        </NavLink>
        <div className="mt-2 flex items-center gap-2.5 border-t border-sidebar-border px-2 pt-3">
          <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-brand-orange text-xs font-bold text-[#0b1220]">NM</span>
          <div className="flex flex-col text-xs text-sidebar-foreground">
            <span className="text-[13px] font-semibold text-sidebar-accent-foreground">[User name]</span>
            GN Ragav Motors
          </div>
        </div>
      </div>
    </aside>
  );
}
