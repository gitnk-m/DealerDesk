import { LayoutDashboard, MessageSquareText, CalendarCheck, Bike, Users, Wrench, Layers, UserCog, History, Building2, Truck, Landmark, Wallet, ShoppingBag, Settings2, Cog, Package, ReceiptText, ClipboardCheck } from "lucide-react";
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
  {
    label: "Workshop and parts",
    icon: Package,
    items: [
      { to: "/workshop", label: "Workshop", icon: ClipboardCheck, action: "workshop_view" },
      { to: "/parts", label: "Spare parts", icon: Cog, action: "parts_view" },
      { to: "/parts-sales", label: "Parts sales", icon: ReceiptText, action: "parts_sales_view" },
    ],
  },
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

const MAX_ROWS = 6; // docs/design-system/components/Sidebar.md

/**
 * The entries a role sees. A category left with one link becomes that link, and an empty one is dropped.
 * A role with few links in all (Sale, Service) sees them directly, without categories.
 */
export function navFor(role) {
  if (role === "master") return MASTER_NAV;
  if (!DEALER_ROLES.includes(role)) return [];
  const allowed = (entries) => entries.filter((e) => !e.action || roleCan(role, e.action));
  const links = DEALER_NAV.flatMap((e) => allowed(e.items ?? [e]));
  if (links.length <= MAX_ROWS) return links;
  return allowed(DEALER_NAV).flatMap((entry) => {
    if (!entry.items) return [entry];
    const items = allowed(entry.items);
    return items.length > 1 ? [{ ...entry, items }] : items;
  });
}

export const homePathFor = (role) => (role === "master" ? "/master/dealers" : "/dashboard");
