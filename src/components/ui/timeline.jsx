import { cn } from "@/lib/utils";

const tones = {
  default: "bg-card border-border text-muted-foreground",
  accent: "bg-warning border-warning text-warning-foreground",
  success: "bg-success border-success text-success-foreground",
  info: "bg-info border-info text-info-foreground",
  danger: "bg-destructive/10 border-destructive/20 text-destructive",
};

/**
 * A dated history: follow-up logs, the activity log.
 * items = [{ id, title, description?, meta?, icon?, tone? }] — newest first.
 */
function Timeline({ items, className }) {
  return (
    <ol className={cn("relative flex flex-col", className)}>
      {items.map((item, i) => {
        const Icon = item.icon;
        const last = i === items.length - 1;
        return (
          <li key={item.id} className="relative flex gap-3 pb-5 last:pb-0">
            {!last && <span aria-hidden="true" className="absolute top-8 bottom-0 left-[15px] w-px bg-border" />}
            <span
              aria-hidden="true"
              className={cn("relative flex size-8 shrink-0 items-center justify-center rounded-full border", tones[item.tone || "default"])}
            >
              {Icon ? <Icon className="size-4" /> : <span className="size-2 rounded-full bg-current" />}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5 pt-1">
              <p className="text-sm font-semibold leading-5">{item.title}</p>
              {item.description && <p className="text-sm text-foreground/90">{item.description}</p>}
              {item.meta && <p className="text-xs text-muted-foreground">{item.meta}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export { Timeline };
