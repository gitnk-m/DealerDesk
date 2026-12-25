import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogClose = DialogPrimitive.Close;
const DialogPortal = DialogPrimitive.Portal;

const DialogOverlay = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay ref={ref} className={cn("dd-overlay fixed inset-0 z-50 bg-ink/55", className)} {...props} />
));
DialogOverlay.displayName = "DialogOverlay";

const sizes = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-6xl" };

/** Centred dialog. Always give it a DialogTitle (and a DialogDescription where it helps). */
/**
 * Focus goes back to whatever opened the dialog or sheet, also when it was opened from state
 * (a row click, a menu item) rather than a Trigger. Returns the two handlers for Content.
 */
function useReturnFocus(onOpenAutoFocus, onCloseAutoFocus) {
  const opener = React.useRef(null);
  return {
    onOpenAutoFocus: (e) => {
      opener.current = document.activeElement;
      onOpenAutoFocus?.(e);
    },
    onCloseAutoFocus: (e) => {
      onCloseAutoFocus?.(e);
      const el = opener.current;
      opener.current = null;
      if (e.defaultPrevented || !el || el === document.body || !el.isConnected) return;
      e.preventDefault();
      el.focus();
    },
  };
}

const DialogContent = React.forwardRef(
  ({ className, children, size = "md", hideClose = false, onOpenAutoFocus, onCloseAutoFocus, ...props }, ref) => {
  const focusHandlers = useReturnFocus(onOpenAutoFocus, onCloseAutoFocus);
  return (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "dd-dialog fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border bg-card text-card-foreground shadow-md outline-none",
        sizes[size],
        className
      )}
      {...focusHandlers}
      {...props}
    >
      {children}
      {!hideClose && (
        <DialogPrimitive.Close
          aria-label="Close"
          className="absolute top-3 right-3 inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X aria-hidden="true" className="size-4" />
        </DialogPrimitive.Close>
      )}
    </DialogPrimitive.Content>
  </DialogPortal>
  );
});
DialogContent.displayName = "DialogContent";

const DialogHeader = ({ className, ...props }) => (
  <div className={cn("flex flex-col gap-1 px-5 pt-5 pr-12 pb-3", className)} {...props} />
);
const DialogBody = ({ className, ...props }) => (
  <div className={cn("flex-1 overflow-y-auto px-5 py-2", className)} {...props} />
);
const DialogFooter = ({ className, ...props }) => (
  <div className={cn("flex flex-col-reverse gap-2 px-5 pt-3 pb-5 sm:flex-row sm:justify-end", className)} {...props} />
);

const DialogTitle = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn("font-display text-lg leading-6 font-bold tracking-tight", className)} {...props} />
));
DialogTitle.displayName = "DialogTitle";

const DialogDescription = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
));
DialogDescription.displayName = "DialogDescription";

export {
  useReturnFocus,
  Dialog, DialogTrigger, DialogClose, DialogPortal, DialogOverlay, DialogContent,
  DialogHeader, DialogBody, DialogFooter, DialogTitle, DialogDescription,
};
