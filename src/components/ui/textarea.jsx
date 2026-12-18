import * as React from "react";
import { cn } from "@/lib/utils";
import { fieldBase } from "@/components/ui/input";

const Textarea = React.forwardRef(({ className, rows = 3, ...props }, ref) => (
  <textarea ref={ref} rows={rows} className={cn(fieldBase, "min-h-20 px-3 py-2 leading-5", className)} {...props} />
));
Textarea.displayName = "Textarea";

export { Textarea };
