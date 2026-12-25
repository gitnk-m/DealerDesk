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

/** A few short choices as buttons side by side, one tap each (e.g. Cash, UPI, Card). `id` goes on the first one, to focus it. */
function ChoiceButtons({ options, value, onChange, id, className, ...props }) {
  return (
    <RadioGroupPrimitive.Root value={value} onValueChange={onChange} className={cn("grid auto-cols-fr grid-flow-col gap-2", className)} {...props}>
      {options.map((o, i) => (
        <RadioGroupPrimitive.Item
          key={o.value} value={o.value} id={i === 0 ? id : undefined}
          className="h-10 cursor-pointer rounded-md border border-input bg-card px-2 text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[state=checked]:border-primary data-[state=checked]:bg-primary/10 data-[state=checked]:font-semibold data-[state=checked]:ring-1 data-[state=checked]:ring-primary"
        >
          {o.label}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  );
}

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

export { RadioGroup, RadioGroupItem, RadioOption, ChoiceButtons };
