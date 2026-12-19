import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { DialogOverlay, useReturnFocus } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Side panel that slides in from the right (record details) or the left (`side="left"`, the phone menu). */
const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;

const sizes = { md: "sm:max-w-md", lg: "sm:max-w-xl" };

const SheetContent = React.forwardRef(
  ({ className, children, size = "md", side = "right", closeClassName, onOpenAutoFocus, onCloseAutoFocus, ...props }, ref) => {
  const focusHandlers = useReturnFocus(onOpenAutoFocus, onCloseAutoFocus);
  return (
  <DialogPrimitive.Portal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        side === "left"
          ? "dd-sheet-left fixed inset-y-0 left-0 z-50 flex h-full w-full flex-col border-r bg-card text-card-foreground shadow-md outline-none"
          : "dd-sheet fixed inset-y-0 right-0 z-50 flex h-full w-full flex-col border-l bg-card text-card-foreground shadow-md outline-none",
        sizes[size],
        className
      )}
      {...focusHandlers}
      {...props}
    >
      {children}
      <DialogPrimitive.Close
        aria-label="Close"
        className={cn(
          "absolute top-4 right-4 inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
          closeClassName
        )}
      >
        <X aria-hidden="true" className="size-4" />
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
  );
});
SheetContent.displayName = "SheetContent";

const SheetHeader = ({ className, ...props }) => (
  <div className={cn("flex flex-col gap-1 border-b px-6 pt-5 pr-14 pb-4", className)} {...props} />
);
const SheetBody = ({ className, ...props }) => <div className={cn("flex-1 overflow-y-auto px-6 py-5", className)} {...props} />;
const SheetFooter = ({ className, ...props }) => (
  <div className={cn("flex flex-col-reverse gap-2 border-t px-6 py-4 sm:flex-row sm:justify-end", className)} {...props} />
);

const SheetTitle = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn("font-display text-xl leading-7 font-bold tracking-tight", className)} {...props} />
));
SheetTitle.displayName = "SheetTitle";

const SheetDescription = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
));
SheetDescription.displayName = "SheetDescription";

export { Sheet, SheetTrigger, SheetClose, SheetContent, SheetHeader, SheetBody, SheetFooter, SheetTitle, SheetDescription };
