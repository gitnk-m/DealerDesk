import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/typography";
import { useAuth } from "@/app/auth";
import { data } from "@/data";
import { cn } from "@/lib/utils";

/** Where each daily reminder leads. */
const REMINDER_LINKS = {
  followups_due: "/enquiries?tab=due",
  bikes_to_block: "/bookings?tab=needs_vehicle",
  paperwork_pending: "/bookings?tab=paperwork",
  services_to_call: "/services?tab=to_call",
  bikes_promised: "/workshop",
  parts_low: "/parts?tab=low",
};

/** Where a notification leads. */
function linkFor(n) {
  if (REMINDER_LINKS[n.kind]) return REMINDER_LINKS[n.kind];
  if (n.entityType === "booking" && n.entityId) return `/bookings?open=${n.entityId}`;
  if (n.entityType === "dealer" && n.entityId) return `/master/dealers/${n.entityId}`;
  return null;
}

/**
 * Bell with the unread count; opens the latest notifications. Checks for new ones every minute.
 * On the first open of the day it asks for today's reminders (follow-ups, bikes to block, paperwork,
 * services, promised bikes, low parts, subscription warnings); the database makes them once per person per day.
 * tone "dark" for the navy sidebar and phone bar.
 */
export function NotificationBell({ className }) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const enabled = Boolean(profile);
  const isMaster = profile?.role === "master";
  // Today's reminders. Checked again every 30 minutes, so an app left open overnight gets the new day's.
  useQuery({
    queryKey: ["reminders"],
    queryFn: async () => {
      const made = await data.notifications.makeReminders();
      if (made > 0) qc.invalidateQueries({ queryKey: ["notifications", "list"] });
      return made;
    },
    enabled,
    staleTime: 30 * 60_000,
    refetchInterval: 30 * 60_000,
    retry: false,
  });
  const { data: items = [] } = useQuery({
    queryKey: ["notifications", "list"],
    queryFn: () => data.notifications.list(),
    enabled,
    refetchInterval: 60_000,
  });
  const markRead = useMutation({
    mutationFn: (ids) => data.notifications.markRead(ids),
    onSettled: () => qc.invalidateQueries({ queryKey: ["notifications", "list"] }),
  });
  if (!enabled) return null;

  const unread = items.filter((n) => !n.readAt);
  const label = unread.length ? `Notifications, ${unread.length} unread` : "Notifications";

  const openOne = (n) => {
    if (!n.readAt) markRead.mutate([n.id]);
    setOpen(false);
    const to = linkFor(n);
    if (to) navigate(to);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          className={cn("relative text-white hover:bg-sidebar-accent hover:text-white", className)}
        >
          {unread.length ? <BellRing aria-hidden="true" /> : <Bell aria-hidden="true" />}
          {unread.length > 0 && (
            <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-orange px-1 text-[11px] font-bold text-ink">
              {unread.length > 9 ? "9+" : unread.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <Text variant="label">Notifications</Text>
          {unread.length > 0 && (
            <Button variant="ghost" onClick={() => markRead.mutate(unread.map((n) => n.id))}>
              Mark all read
            </Button>
          )}
        </div>
        {items.length === 0 ? (
          <Text variant="small" tone="muted" className="px-4 py-6 text-center">{isMaster
            ? "Nothing yet. Subscription warnings for your dealers show here."
            : "Nothing yet. Each day's reminders, and news like a bike arriving for a waiting booking, show here."}</Text>
        ) : (
          <ul className="max-h-96 overflow-y-auto">
            {items.map((n) => (
              <li key={n.id} className="border-b last:border-b-0">
                <button
                  type="button"
                  onClick={() => openOne(n)}
                  className={cn(
                    "flex w-full cursor-pointer gap-3 px-4 py-3 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
                    !n.readAt && "bg-brand-orange/5"
                  )}
                >
                  <span aria-hidden="true" className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand-orange")} />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-semibold">{n.title}{!n.readAt && <span className="sr-only"> (unread)</span>}</span>
                    {n.body && <span className="text-[13px] text-foreground/90">{n.body}</span>}
                    <span className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
