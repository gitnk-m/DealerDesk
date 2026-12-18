import * as React from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, MobileInput, PasswordInput } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { toast } from "@/components/ui/toaster";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMPTY = { fullName: "", email: "", mobile: "", password: "" };

function validate(v, who) {
  const e = {};
  if (v.fullName.trim().length < 2) e.fullName = `Enter the ${who}'s full name.`;
  if (!EMAIL.test(v.email.trim())) e.email = "Enter a valid email, like owner@example.com.";
  if (v.mobile && !/^[6-9][0-9]{9}$/.test(v.mobile)) e.mobile = "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.";
  if (v.password.length < 8) e.password = "Use at least 8 characters.";
  return e;
}

/**
 * Create a login (Master: a dealer's admin; Admin: an executive). No email is sent:
 * the creator passes on the email and temporary password, shown once after saving.
 * mutation: a useMutation whose mutationFn takes { fullName, email, mobile, password }.
 * who: "admin" or "executive", used in the wording.
 */
export function AddLoginDialog({ open, onOpenChange, mutation, who, title, description }) {
  const [values, setValues] = React.useState(EMPTY);
  const [errors, setErrors] = React.useState({});
  const [created, setCreated] = React.useState(null);
  const create = mutation;
  const Who = who[0].toUpperCase() + who.slice(1);

  React.useEffect(() => {
    if (open) {
      setValues(EMPTY);
      setErrors({});
      setCreated(null);
    }
  }, [open]);

  const set = (field) => (e) => {
    const value = e.target.value;
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors(({ [field]: _, ...rest }) => rest);
  };

  async function submit(e) {
    e.preventDefault();
    const found = validate(values, who);
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`login-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    try {
      await create.mutateAsync({
        fullName: values.fullName.trim(),
        email: values.email.trim().toLowerCase(),
        mobile: values.mobile || undefined,
        password: values.password,
      });
      setCreated({ name: values.fullName.trim(), email: values.email.trim().toLowerCase(), password: values.password });
      toast.success(`${values.fullName.trim()} can now sign in`);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={create.isPending ? undefined : onOpenChange}>
      <DialogContent>
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>{Who} login created</DialogTitle>
              <DialogDescription>
                Give these details to {created.name}. They should change the password after signing in
                (user menu → Change password).
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-md border bg-muted/40 p-4 text-sm">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="font-medium break-all">{created.email}</dd>
                <dt className="text-muted-foreground">Password</dt>
                <dd className="font-mono break-all">{created.password}</dd>
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">This password is not shown again.</p>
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
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              <FormField label="Full name" required error={errors.fullName} id="login-fullName">
                <Input value={values.fullName} onChange={set("fullName")} autoComplete="off" maxLength={120} />
              </FormField>
              <FormField label="Email" required error={errors.email} hint="They sign in with this" id="login-email">
                <Input type="email" value={values.email} onChange={set("email")} autoComplete="off" />
              </FormField>
              <FormField label="Mobile" optional error={errors.mobile} id="login-mobile">
                <MobileInput value={values.mobile} onChange={set("mobile")} />
              </FormField>
              <FormField label="Temporary password" required error={errors.password} hint="At least 8 characters" id="login-password">
                <PasswordInput value={values.password} onChange={set("password")} autoComplete="new-password" />
              </FormField>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={create.isPending}>Cancel</Button>
              </DialogClose>
              <Button type="submit" loading={create.isPending}>Create login</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
