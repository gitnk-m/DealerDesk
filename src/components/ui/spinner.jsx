import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Decorative by default. Pass `label` when the spinner is the only sign that something is loading. */
function Spinner({ className, label }) {
  return (
    <span role={label ? "status" : undefined} className="inline-flex items-center">
      <Loader2 aria-hidden="true" className={cn("size-4 animate-spin", className)} />
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

export { Spinner };
