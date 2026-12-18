import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({ label, value, delta, trend }) {
  return (
    <Card className="flex flex-col gap-1.5 px-5 py-4">
      <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
      <span className="font-display text-[28px] font-bold leading-8 tracking-tight">{value}</span>
      {delta && (
        <span
          className={cn(
            "text-xs font-medium text-muted-foreground",
            trend === "up" && "text-success-foreground",
            trend === "down" && "text-destructive"
          )}
        >
          {delta}
        </span>
      )}
    </Card>
  );
}
