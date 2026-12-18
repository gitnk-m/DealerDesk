import { cn } from "@/lib/utils";

/** Horizontal DealerDesk wordmark. `tone="light"` for navy backgrounds. */
export function Logo({ tone = "light", className }) {
  return (
    <span className={cn("font-display text-2xl font-bold tracking-tight", tone === "light" ? "text-white" : "text-brand-navy dark:text-white", className)}>
      dealer<span className={cn("font-normal", tone === "light" ? "text-brand-orange" : "text-brand-orange-deep")}>desk</span>
    </span>
  );
}
