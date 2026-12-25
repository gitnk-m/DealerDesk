import { format, isToday, isTomorrow, isYesterday } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { JOB_STATUSES, isLate } from "@/domain/jobCards";
import { cn } from "@/lib/utils";

const TONES = { open: "info", in_progress: "warning", ready: "success", delivered: "neutral", cancelled: "neutral" };
export const JobBadge = ({ card }) => <Badge variant={TONES[card.status]}>{JOB_STATUSES[card.status]}</Badge>;

/** "Today, 5:00 PM", "Tomorrow, 11:00 AM" or "28/12/2026, 5:00 PM" */
export function promisedText(iso) {
  const d = new Date(iso);
  const day = isToday(d) ? "Today" : isTomorrow(d) ? "Tomorrow" : isYesterday(d) ? "Yesterday" : format(d, "dd/MM/yyyy");
  return `${day}, ${format(d, "h:mm a")}`;
}

/** The promised time, in red with "Late" once it has passed. */
export const Promised = ({ card }) => {
  const late = isLate(card);
  return (
    <span className={cn("flex flex-col", late && "font-semibold text-destructive")}>
      <span>{promisedText(card.promisedAt)}</span>
      {late && <span className="text-xs">Late</span>}
    </span>
  );
};
