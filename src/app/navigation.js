import { LayoutDashboard, MessageSquareText, CalendarCheck, Bike, Users, Wrench, Layers, UserCog, History, Building2, Truck, Landmark, Wallet, ShoppingBag, Settings2 } from "lucide-react";
import { DEALER_ROLES } from "@/domain/constants";
import { roleCan } from "@/domain/access";

// Sidebar entries, top to bottom: a link, or a category (with `items`) that opens to its links.
// `action` is what the role must be able to do (src/domain/access.js) to see a link; without one, every
// login of the dealership sees it. `count` names a live count beside it.
const DEALER_NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  {
    label: "Sales",
    icon: ShoppingBag,
    items: [
      { to: "/enquiries", label: "Enquiries", icon: MessageSquareText, action: "enquiries" },
      { to: "/bookings", label: "Bookings", icon: CalendarCheck, action: "bookings_view" },
      { to: "/stock", label: "Vehicle stock", icon: Bike },
      { to: "/customers", label: "Customers", icon: Users, action: "enquiries" },
    ],
  },
  { to: "/services", label: "Services", icon: Wrench, action: "service_calls", count: "servicesToCall" },
  { to: "/accounts", label: "Accounts", icon: Wallet, action: "accounts" },
  {
    label: "Manage",
    icon: Settings2,
    items: [
      { to: "/catalogue", label: "Catalogue", icon: Layers, action: "catalogue" },
      { to: "/vendors", label: "Vendors", icon: Truck, action: "settings" },
      { to: "/financiers", label: "Financiers", icon: Landmark, action: "settings" },
      { to: "/logins", label: "Logins", icon: UserCog, action: "settings" },
      { to: "/activity", label: "Activity log", icon: History, action: "settings" },
    ],
  },
];

const MASTER_NAV = [
  { to: "/master/dealers", label: "Dealers", icon: Building2 },
  { to: "/master/activity", label: "Activity log", icon: History },
];

/** The entries a role sees. A category left with one link becomes that link; an empty one is dropped. */
export function navFor(role) {
  if (role === "master") return MASTER_NAV;
  if (!DEALER_ROLES.includes(role)) return [];
  const allowed = (entries) => entries.filter((e) => !e.action || roleCan(role, e.action));
  return allowed(DEALER_NAV).flatMap((entry) => {
    if (!entry.items) return [entry];
    const items = allowed(entry.items);
    return items.length > 1 ? [{ ...entry, items }] : items;
  });
}

export const homePathFor = (role) => (role === "master" ? "/master/dealers" : "/dashboard");
