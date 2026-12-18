import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef(({ className, type = "text", ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(
      "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:opacity-50 aria-[invalid=true]:border-destructive",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

const Label = ({ className, ...props }) => (
  <label className={cn("text-[13px] font-medium leading-[18px]", className)} {...props} />
);

export { Input, Label };
