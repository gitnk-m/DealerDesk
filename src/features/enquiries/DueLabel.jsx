import { AlertCircle, CalendarClock } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { dueState } from "./queries";

/** "Overdue since 12/12/2026" / "Due today" / "Next 21/12/2026" for an open enquiry. */
export function DueLabel({ enquiry, className }) {
  const state = dueState(enquiry);
  if (!state) return null;
  const text = state === "overdue" ? `Overdue since ${formatDate(enquiry.nextFollowUpOn)}` : state === "today" ? "Due today" : `Next ${formatDate(enquiry.nextFollowUpOn)}`;
  const Icon = state === "overdue" ? AlertCircle : CalendarClock;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-semibold",
        state === "overdue" ? "text-destructive" : state === "today" ? "text-brand-orange-deep" : "text-muted-foreground",
        className
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {text}
    </span>
  );
}
