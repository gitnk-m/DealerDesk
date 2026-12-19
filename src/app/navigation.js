import { LayoutDashboard, MessageSquareText, CalendarCheck, Bike, Users, Wrench, Layers, UserCog, History, Building2, Truck, Landmark } from "lucide-react";

// Sidebar entries per role. `roles` lists who sees the entry. `count` names a live count shown beside it.
export const NAV_SECTIONS = [
  {
    roles: ["admin", "executive"],
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/enquiries", label: "Enquiries", icon: MessageSquareText },
      { to: "/bookings", label: "Bookings", icon: CalendarCheck },
      { to: "/stock", label: "Vehicle stock", icon: Bike },
      { to: "/customers", label: "Customers", icon: Users },
      { to: "/services", label: "Services", icon: Wrench, count: "servicesToCall" },
    ],
  },
  {
    roles: ["executive"],
    items: [{ to: "/catalogue", label: "Catalogue", icon: Layers }],
  },
  {
    title: "Manage",
    roles: ["admin"],
    items: [
      { to: "/catalogue", label: "Catalogue", icon: Layers },
      { to: "/vendors", label: "Vendors", icon: Truck },
      { to: "/financiers", label: "Financiers", icon: Landmark },
      { to: "/users", label: "Users", icon: UserCog },
      { to: "/activity", label: "Activity log", icon: History },
    ],
  },
  {
    roles: ["master"],
    items: [
      { to: "/master/dealers", label: "Dealers", icon: Building2 },
      { to: "/master/activity", label: "Activity log", icon: History },
    ],
  },
];

export const navFor = (role) => NAV_SECTIONS.filter((s) => s.roles.includes(role));

export const homePathFor = (role) => (role === "master" ? "/master/dealers" : "/dashboard");
