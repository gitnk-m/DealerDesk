import * as React from "react";
import { format } from "date-fns";
import { CalendarDays } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { triggerBase } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const DATE_FORMAT = "dd/MM/yyyy";

/**
 * Date field shown as DD/MM/YYYY. value: Date | null. onChange(Date | null).
 * minDate / maxDate limit what can be picked (e.g. a follow-up can't be in the past).
 * id and aria-* props go to the trigger, so it works inside FormField.
 */
const DatePicker = React.forwardRef(
  ({ value, onChange, placeholder = "DD/MM/YYYY", minDate, maxDate, disabled, clearable = true, className, ...triggerProps }, ref) => {
    const [open, setOpen] = React.useState(false);
    const disabledDays = [minDate && { before: minDate }, maxDate && { after: maxDate }].filter(Boolean);
    const pick = (d) => {
      onChange?.(d ?? null);
      setOpen(false);
    };

    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild disabled={disabled}>
          <button ref={ref} type="button" className={cn(triggerBase, !value && "text-muted-foreground", className)} {...triggerProps}>
            <span>{value ? format(value, DATE_FORMAT) : placeholder}</span>
            <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-2">
          <Calendar
            mode="single"
            selected={value ?? undefined}
            defaultMonth={value ?? undefined}
            onSelect={pick}
            disabled={disabledDays}
            autoFocus
          />
          <div className="flex justify-between gap-2 border-t px-1 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => pick(new Date())}>
              Today
            </Button>
            {clearable && value && (
              <Button type="button" variant="ghost" size="sm" onClick={() => pick(null)}>
                Clear
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    );
  }
);
DatePicker.displayName = "DatePicker";

export { DatePicker };
