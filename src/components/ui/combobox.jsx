import * as React from "react";
import { Command } from "cmdk";
import { Check, ChevronsUpDown, Plus, Search } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { triggerBase } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const normalise = (o) => (typeof o === "string" ? { value: o, label: o } : o);

/**
 * Pick from a list, or (with `allowCreate`) type a value that is not in the list.
 * Used for colour at vehicle intake: suggestions from colours already used for the variant,
 * and a new colour can be typed in.
 * options = [{ value, label }] or ["Text", …]. onChange(value).
 * id and aria-* props go to the trigger, so it works inside FormField.
 */
const Combobox = React.forwardRef(
  (
    {
      options = [],
      value,
      onChange,
      placeholder = "Select…",
      searchPlaceholder = "Search…",
      emptyText = "No match found.",
      allowCreate = false,
      createLabel = (text) => `Use "${text}"`,
      disabled,
      className,
      ...triggerProps
    },
    ref
  ) => {
    const [open, setOpen] = React.useState(false);
    const [search, setSearch] = React.useState("");
    const items = options.map(normalise);
    const selected = items.find((o) => o.value === value);
    const typed = search.trim();
    const exists = items.some((o) => o.label.toLowerCase() === typed.toLowerCase());
    const displayLabel = selected ? selected.label : value || "";

    const choose = (v) => {
      onChange?.(v);
      setOpen(false);
      setSearch("");
    };

    return (
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setSearch(""); }}>
        <PopoverTrigger asChild disabled={disabled}>
          <button
            ref={ref}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-haspopup="listbox"
            className={cn(triggerBase, !displayLabel && "text-muted-foreground", className)}
            {...triggerProps}
          >
            <span className="truncate">{displayLabel || placeholder}</span>
            <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-56 p-0">
          <Command loop>
            <div className="flex items-center gap-2 border-b px-3">
              <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <Command.Input
                value={search}
                onValueChange={setSearch}
                placeholder={searchPlaceholder}
                className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>
            <Command.List className="max-h-64 overflow-y-auto p-1">
              {!(allowCreate && typed) && (
                <Command.Empty className="px-2 py-3 text-sm text-muted-foreground">{emptyText}</Command.Empty>
              )}
              {items.map((o) => (
                <Command.Item
                  key={o.value}
                  value={o.label}
                  onSelect={() => choose(o.value)}
                  className="relative flex min-h-9 cursor-pointer items-center rounded-md py-2 pr-8 pl-2 text-sm outline-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
                >
                  {o.label}
                  {o.value === value && (
                    <Check aria-hidden="true" className="absolute right-2 size-4 text-brand-orange-deep" />
                  )}
                </Command.Item>
              ))}
              {allowCreate && typed && !exists && (
                <Command.Item
                  forceMount
                  value={`__create__${typed}`}
                  onSelect={() => choose(typed)}
                  className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm font-medium text-brand-orange-deep outline-none data-[selected=true]:bg-accent"
                >
                  <Plus aria-hidden="true" className="size-4" />
                  {createLabel(typed)}
                </Command.Item>
              )}
            </Command.List>
          </Command>
        </PopoverContent>
      </Popover>
    );
  }
);
Combobox.displayName = "Combobox";

export { Combobox };
