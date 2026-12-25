import * as React from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronDown, ChevronsUpDown, KeyRound, LogOut } from "lucide-react";
import { useAuth } from "@/app/auth";
import { useCan } from "@/app/use-can";
import { navFor } from "@/app/navigation";
import { ROLE_LABELS } from "@/domain/constants";
import { Logo } from "@/components/Logo";
import { ChangePasswordDialog } from "@/features/auth/ChangePasswordDialog";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useServices, callState } from "@/features/services/queries";

/** Services to call about (overdue or due now), beside Services. */
function ServicesToCall() {
  const { data = [] } = useServices();
  const n = data.filter((s) => ["overdue", "due"].includes(callState(s))).length;
  if (!n) return null;
  return (
    <span className="ml-auto rounded-full bg-brand-orange px-2 py-0.5 text-[11px] font-bold text-ink">
      {n}
      <span className="sr-only"> to call</span>
    </span>
  );
}
const COUNTS = { servicesToCall: ServicesToCall };

const itemClass = ({ isActive }) =>
  cn(
    "flex shrink-0 min-h-10 items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-brand-orange",
    isActive && "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
  );

function NavItem({ entry: { to, label, icon: Icon, count }, onNavigate }) {
  const Count = count && COUNTS[count];
  return (
    <NavLink to={to} className={itemClass} onClick={onNavigate}>
      <Icon className="size-[18px]" aria-hidden="true" />
      {label}
      {Count && <Count />}
    </NavLink>
  );
}

/** A category that opens to its links. While closed, it is marked when the current page is inside it. */
function NavCategory({ entry: { label, icon: Icon, items }, open, current, onToggle, onNavigate }) {
  const id = React.useId();
  const box = React.useRef(null);
  // on a short screen, bring the opened links into view
  React.useEffect(() => { if (open) box.current?.scrollIntoView({ block: "nearest" }); }, [open]);
  return (
    <div ref={box} className="flex shrink-0 flex-col gap-1">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className={cn(itemClass({ isActive: current && !open }), "w-full cursor-pointer text-left")}>
        <Icon className="size-[18px]" aria-hidden="true" />
        {label}
        <ChevronDown aria-hidden="true" className={cn("ml-auto size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      <div id={id} role="group" aria-label={label} hidden={!open} className={cn("ml-5 flex-col gap-1 border-l border-sidebar-border pl-2", open && "flex")}>
        {items.map((item) => <NavItem key={item.to} entry={item} onNavigate={onNavigate} />)}
      </div>
    </div>
  );
}

const initials = (name = "") =>
  name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

/** Logo, navigation for the user's role, and the user menu. Used in the sidebar and the phone menu. */
export function SidebarContent({ onNavigate, showBell = false }) {
  const { profile, dealer, signOut } = useAuth();
  const { can } = useCan();
  const { pathname } = useLocation();
  const nav = navFor(profile.role, can);
  const currentCategory = nav.find((e) => e.items?.some((i) => pathname === i.to || pathname.startsWith(`${i.to}/`)))?.label ?? null;
  // One category open at a time. Going to a page opens the category it is in.
  const [openCategory, setOpenCategory] = React.useState(currentCategory);
  React.useEffect(() => { if (currentCategory) setOpenCategory(currentCategory); }, [currentCategory, pathname]);
  const [changingPassword, setChangingPassword] = React.useState(false);
  const menuTrigger = React.useRef(null);

  return (
    <div className="flex h-full flex-col gap-6 bg-sidebar px-4 py-6">
      <div className="flex items-center justify-between gap-2 pl-2">
        <Logo />
        {showBell && <NotificationBell />}
      </div>
      {/* Only the links scroll: the logo and the user menu always stay in view. The side padding keeps focus rings whole. */}
      <nav aria-label="Main" className="-mx-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1 py-0.5">
        {nav.map((entry) =>
          entry.items ? (
            <NavCategory
              key={entry.label}
              entry={entry}
              open={openCategory === entry.label}
              current={currentCategory === entry.label}
              onToggle={() => setOpenCategory((o) => (o === entry.label ? null : entry.label))}
              onNavigate={onNavigate}
            />
          ) : (
            <NavItem key={entry.to} entry={entry} onNavigate={onNavigate} />
          )
        )}
      </nav>

      <div className="border-t border-sidebar-border pt-3">
        <DropdownMenu>
          <DropdownMenuTrigger ref={menuTrigger} className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-brand-orange">
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-orange text-xs font-bold text-ink">
              {initials(profile.fullName)}
            </span>
            <span className="flex min-w-0 flex-1 flex-col text-xs text-sidebar-foreground">
              <span className="truncate text-[13px] font-semibold text-sidebar-accent-foreground">{profile.fullName}</span>
              <span className="truncate">{dealer?.name ?? ROLE_LABELS[profile.role]}</span>
            </span>
            <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-sidebar-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-56">
            <DropdownMenuLabel>
              {ROLE_LABELS[profile.role]}
              {profile.email && <span className="block truncate font-normal">{profile.email}</span>}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setChangingPassword(true)}>
              <KeyRound aria-hidden="true" />
              Change password
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={signOut}>
              <LogOut aria-hidden="true" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} returnFocusRef={menuTrigger} />
      </div>
    </div>
  );
}

export function AppSidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-62 shrink-0 md:block">
      <SidebarContent showBell />
    </aside>
  );
}
