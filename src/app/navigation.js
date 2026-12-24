import { LayoutDashboard, MessageSquareText, CalendarCheck, Bike, Users, Wrench, Layers, UserCog, History, Building2, Truck, Landmark, Wallet } from "lucide-react";
import { DEALER_ROLES } from "@/domain/constants";
import { roleCan } from "@/domain/access";

// Sidebar entries. `action` is what the role must be able to do (src/domain/access.js) to see the
// entry; without one, every login of the dealership sees it. `count` names a live count beside it.
const DEALER_SECTIONS = [
  {
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/enquiries", label: "Enquiries", icon: MessageSquareText, action: "enquiries" },
      { to: "/bookings", label: "Bookings", icon: CalendarCheck, action: "bookings_view" },
      { to: "/stock", label: "Vehicle stock", icon: Bike },
      { to: "/customers", label: "Customers", icon: Users, action: "enquiries" },
      { to: "/services", label: "Services", icon: Wrench, action: "service_calls", count: "servicesToCall" },
      { to: "/accounts", label: "Accounts", icon: Wallet, action: "accounts" },
    ],
  },
  {
    title: "Manage",
    items: [
      { to: "/catalogue", label: "Catalogue", icon: Layers, action: "catalogue" },
      { to: "/vendors", label: "Vendors", icon: Truck, action: "settings" },
      { to: "/financiers", label: "Financiers", icon: Landmark, action: "settings" },
      { to: "/logins", label: "Logins", icon: UserCog, action: "settings" },
      { to: "/activity", label: "Activity log", icon: History, action: "settings" },
    ],
  },
];

const MASTER_SECTIONS = [
  {
    items: [
      { to: "/master/dealers", label: "Dealers", icon: Building2 },
      { to: "/master/activity", label: "Activity log", icon: History },
    ],
  },
];

export function navFor(role) {
  if (role === "master") return MASTER_SECTIONS;
  if (!DEALER_ROLES.includes(role)) return [];
  return DEALER_SECTIONS
    .map((s) => ({ ...s, items: s.items.filter((i) => !i.action || roleCan(role, i.action)) }))
    .filter((s) => s.items.length > 0);
}

export const homePathFor = (role) => (role === "master" ? "/master/dealers" : "/dashboard");
