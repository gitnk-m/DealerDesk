import * as React from "react";
import { AlertCircle } from "lucide-react";
import { Label } from "@/components/ui/input";
import { cn } from "@/lib/utils";

function FieldMessages({ hintId, errorId, hint, error }) {
  return (
    <>
      {hint && !error && (
        <p id={hintId} className="text-xs leading-4 text-muted-foreground">{hint}</p>
      )}
      {error && (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 text-xs leading-4 font-medium text-destructive">
          <AlertCircle aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          {error}
        </p>
      )}
    </>
  );
}

function RequiredMark({ required, optional }) {
  if (required) return <span aria-hidden="true" className="text-destructive"> *</span>;
  if (optional) return <span className="font-normal text-muted-foreground"> (optional)</span>;
  return null;
}

/**
 * A labelled control with an optional hint and error.
 * Wrap exactly one control (Input, MobileInput, Textarea, SimpleSelect, Combobox, DatePicker).
 * FormField gives it an id, aria-describedby, aria-invalid and aria-required.
 * Put the format in `hint` ("17 characters"), and say how to fix a problem in `error`.
 */
function FormField({ label, hint, error, required, optional, id: idProp, className, children }) {
  const autoId = React.useId();
  const child = React.Children.only(children);
  const id = idProp || child.props.id || autoId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [error ? errorId : hint ? hintId : null, child.props["aria-describedby"]].filter(Boolean).join(" ") || undefined;

  const control = React.cloneElement(child, {
    id,
    "aria-describedby": describedBy,
    "aria-invalid": error ? true : child.props["aria-invalid"],
    "aria-required": required || child.props["aria-required"],
  });

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        <RequiredMark required={required} optional={optional} />
      </Label>
      {control}
      <FieldMessages hintId={hintId} errorId={errorId} hint={hint} error={error} />
    </div>
  );
}

/** A group of related controls (radio buttons, checkboxes) under one visible legend. */
function FieldGroup({ legend, hint, error, required, optional, className, children }) {
  const id = React.useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <fieldset
      className={cn("flex flex-col gap-2", className)}
      aria-describedby={error ? errorId : hint ? hintId : undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className="mb-1 text-[13px] leading-[18px] font-medium text-foreground">
        {legend}
        <RequiredMark required={required} optional={optional} />
      </legend>
      {children}
      <FieldMessages hintId={hintId} errorId={errorId} hint={hint} error={error} />
    </fieldset>
  );
}

export { FormField, FieldGroup };
