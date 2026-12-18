import * as React from "react";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { cn } from "@/lib/utils";

const RadioGroup = React.forwardRef(({ className, ...props }, ref) => (
  <RadioGroupPrimitive.Root ref={ref} className={cn("flex flex-col gap-1", className)} {...props} />
));
RadioGroup.displayName = "RadioGroup";

const RadioGroupItem = React.forwardRef(({ className, ...props }, ref) => (
  <RadioGroupPrimitive.Item
    ref={ref}
    className={cn(
      "peer flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-input bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary",
      className
    )}
    {...props}
  >
    <RadioGroupPrimitive.Indicator className="size-2.5 rounded-full bg-primary" />
  </RadioGroupPrimitive.Item>
));
RadioGroupItem.displayName = "RadioGroupItem";

/** One radio option with its label (and optional description) as one tap target. */
function RadioOption({ value, label, description, disabled, className }) {
  const id = React.useId();
  return (
    <div className={cn("flex items-start gap-3 py-1", className)}>
      <RadioGroupItem value={value} id={id} disabled={disabled} aria-describedby={description ? `${id}-desc` : undefined} className="mt-px" />
      <div className="flex flex-col gap-0.5">
        <label htmlFor={id} className="cursor-pointer text-sm font-medium leading-5">{label}</label>
        {description && <p id={`${id}-desc`} className="text-xs text-muted-foreground">{description}</p>}
      </div>
    </div>
  );
}

export { RadioGroup, RadioGroupItem, RadioOption };
