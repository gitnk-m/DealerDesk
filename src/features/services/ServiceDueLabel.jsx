import { AlertCircle, CalendarClock } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { callState } from "./queries";

/**
 * When to act on an open service: "Call planned 21/12/2026", "Overdue since 18/12/2026",
 * "Due 25/12/2026 or 750 km". Closed services show nothing.
 */
export function ServiceDueLabel({ service: s, className }) {
  const state = callState(s);
  if (!state) return null;
  const km = s.dueAfterKm ? ` or ${s.dueAfterKm.toLocaleString("en-IN")} km` : "";
  let text;
  if (s.nextFollowUpOn) {
    text = state === "overdue" ? `Call was planned ${formatDate(s.nextFollowUpOn)}` : state === "due" ? "Call today" : `Call on ${formatDate(s.nextFollowUpOn)}`;
  } else {
    text = state === "overdue" ? `Overdue since ${formatDate(s.dueOn)}${km}` : `Due ${formatDate(s.dueOn)}${km}`;
  }
  const Icon = state === "overdue" ? AlertCircle : CalendarClock;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-semibold",
        state === "overdue" ? "text-destructive" : state === "due" ? "text-brand-orange-deep" : "text-muted-foreground",
        className
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {text}
    </span>
  );
}
