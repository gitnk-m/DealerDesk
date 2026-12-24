import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { toast } from "@/components/ui/toaster";
import { useResetPassword } from "./queries";

/**
 * Give someone a new temporary password (Admin: another of their logins; Master: a dealer admin).
 * Nothing is emailed: the new password is shown once, to pass on in person or by phone.
 * user: { id, fullName, email }.
 */
export function ResetPasswordDialog({ user, open, onOpenChange }) {
  const reset = useResetPassword();
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState(null);
  const [done, setDone] = React.useState(null);

  React.useEffect(() => {
    if (open) {
      setPassword("");
      setError(null);
      setDone(null);
    }
  }, [open, user?.id]);

  async function submit(e) {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password.length > 72) return setError("Use at most 72 characters.");
    setError(null);
    try {
      await reset.mutateAsync({ userId: user.id, password });
      setDone({ name: user.fullName, email: user.email, password });
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={reset.isPending ? undefined : onOpenChange}>
      <DialogContent>
        {done ? (
          <>
            <DialogHeader>
              <DialogTitle>Password reset</DialogTitle>
              <DialogDescription>
                Give these details to {done.name}. They should change the password after signing in
                (user menu → Change password).
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-md border bg-muted/40 p-4 text-sm">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="font-medium break-all">{done.email}</dd>
                <dt className="text-muted-foreground">Password</dt>
                <dd className="font-mono break-all">{done.password}</dd>
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">This password is not shown again. Their old password no longer works.</p>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button>Done</Button>
              </DialogClose>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} noValidate className="contents">
            <DialogHeader>
              <DialogTitle>Reset password for {user?.fullName}</DialogTitle>
              <DialogDescription>
                Set a temporary password for {user?.email}. Their old password stops working straight away.
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <FormField label="New temporary password" required error={error} hint="At least 8 characters" id="reset-password">
                <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" maxLength={72} />
              </FormField>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={reset.isPending}>Cancel</Button>
              </DialogClose>
              <Button type="submit" loading={reset.isPending}>Reset password</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
