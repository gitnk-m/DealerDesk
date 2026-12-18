import { AlertTriangle } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/**
 * "Are you sure?" before an action that is hard to undo.
 * Labels are verbs: confirmLabel="Cancel booking", cancelLabel="Keep booking". Never "OK".
 * `destructive` makes the confirm button red and adds a warning icon.
 * onConfirm may return a promise: the button shows a spinner until it settles (use `loading` to control it yourself).
 */
function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel = "Go back",
  destructive = false,
  loading = false,
  onConfirm,
}) {
  return (
    <Dialog open={open} onOpenChange={loading ? undefined : onOpenChange}>
      <DialogContent size="sm" role="alertdialog" hideClose>
        <DialogHeader className="pr-5">
          <div className="flex items-start gap-3">
            {destructive && (
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <AlertTriangle aria-hidden="true" className="size-4" />
              </span>
            )}
            <div className="flex flex-col gap-1">
              <DialogTitle>{title}</DialogTitle>
              {description && <DialogDescription>{description}</DialogDescription>}
            </div>
          </div>
        </DialogHeader>
        {children && <div className="px-5 py-2">{children}</div>}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={loading}>{cancelLabel}</Button>
          </DialogClose>
          <Button variant={destructive ? "destructive" : "default"} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export { ConfirmDialog };
