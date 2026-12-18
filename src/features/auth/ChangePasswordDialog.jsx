import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { toast } from "@/components/ui/toaster";
import { data } from "@/data";

const EMPTY = { current: "", next: "", repeat: "" };

function validate(v) {
  const e = {};
  if (!v.current) e.current = "Enter your current password.";
  if (v.next.length < 8) e.next = "Use at least 8 characters.";
  else if (v.next === v.current) e.next = "Choose a password different from the current one.";
  if (!e.next && v.repeat !== v.next) e.repeat = "The two new passwords don't match.";
  return e;
}

/** Any signed-in user changes their own password. */
/** returnFocusRef: what to focus on close (it opens from a menu item, which is gone by then). */
export function ChangePasswordDialog({ open, onOpenChange, returnFocusRef }) {
  const [values, setValues] = React.useState(EMPTY);
  const [errors, setErrors] = React.useState({});
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setValues(EMPTY);
      setErrors({});
    }
  }, [open]);

  const set = (field) => (e) => {
    const value = e.target.value;
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors(({ [field]: _, ...rest }) => rest);
  };

  async function submit(e) {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`password-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      await data.auth.changePassword({ currentPassword: values.current, newPassword: values.next });
      toast.success("Password changed");
      onOpenChange(false);
    } catch (err) {
      if (err.code === "wrong_password") {
        setErrors({ current: err.message });
        document.getElementById("password-current")?.focus();
      } else {
        toast.error(err.message);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={saving ? undefined : onOpenChange}>
      <DialogContent
        size="sm"
        onCloseAutoFocus={(e) => {
          if (!returnFocusRef?.current) return;
          e.preventDefault();
          returnFocusRef.current.focus();
        }}
      >
        <form onSubmit={submit} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>You stay signed in on this device.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormField label="Current password" required error={errors.current} id="password-current">
              <PasswordInput value={values.current} onChange={set("current")} autoComplete="current-password" />
            </FormField>
            <FormField label="New password" required error={errors.next} hint="At least 8 characters" id="password-next">
              <PasswordInput value={values.next} onChange={set("next")} autoComplete="new-password" />
            </FormField>
            <FormField label="Repeat new password" required error={errors.repeat} id="password-repeat">
              <PasswordInput value={values.repeat} onChange={set("repeat")} autoComplete="new-password" />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={saving}>Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={saving}>Change password</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
