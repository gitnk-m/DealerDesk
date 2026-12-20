import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

const Tabs = TabsPrimitive.Root;

const TabsList = React.forwardRef(({ className, ...props }, ref) => (
  // Phones: tabs wrap onto more lines as pills, so every tab shows without sideways scrolling.
  <TabsPrimitive.List ref={ref} className={cn("flex flex-wrap gap-2 sm:flex-nowrap sm:gap-1 sm:overflow-x-auto sm:border-b", className)} {...props} />
));
TabsList.displayName = "TabsList";

/** `count` shows a small number after the label, e.g. Enquiries (3). */
const TabsTrigger = React.forwardRef(({ className, children, count, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "inline-flex h-10 cursor-pointer items-center gap-2 px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 data-[state=active]:font-semibold data-[state=active]:text-foreground",
      // phones: pills
      "rounded-full border border-border bg-card data-[state=active]:border-primary data-[state=active]:bg-primary/10",
      // wider screens: underlined tabs
      "sm:-mb-px sm:rounded-none sm:border-0 sm:border-b-2 sm:border-transparent sm:bg-transparent sm:data-[state=active]:border-primary sm:data-[state=active]:bg-transparent",
      className
    )}
    {...props}
  >
    {children}
    {count != null && (
      <span className="rounded-full bg-muted px-1.5 text-xs font-semibold text-muted-foreground">{count}</span>
    )}
  </TabsPrimitive.Trigger>
));
TabsTrigger.displayName = "TabsTrigger";

const TabsContent = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.Content ref={ref} className={cn("pt-4 outline-none", className)} {...props} />
));
TabsContent.displayName = "TabsContent";

export { Tabs, TabsList, TabsTrigger, TabsContent };
