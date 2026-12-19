import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** A count that opens the screen where the work is. `note` is a short line under it; `alert` makes it red. */
export function DashCard({ to, label, value, note, alert, icon: Icon, loading }) {
  return (
    <Link
      to={to}
      className="group flex flex-col gap-1.5 rounded-lg border bg-card px-5 py-4 text-card-foreground transition-colors hover:border-brand-orange/60 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
        {Icon && <Icon aria-hidden="true" className="size-4" />}
        {label}
        <ChevronRight aria-hidden="true" className="ml-auto size-4 opacity-0 transition-opacity group-hover:opacity-100" />
      </span>
      {loading ? (
        <Skeleton className="h-8 w-12" />
      ) : (
        <span className="font-display text-[28px] leading-8 font-bold tracking-tight">{value}</span>
      )}
      <span className={cn("min-h-4 text-xs font-medium text-muted-foreground", alert && "text-destructive")}>{loading ? "" : note}</span>
    </Link>
  );
}
