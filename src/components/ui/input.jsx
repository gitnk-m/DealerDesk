import * as React from "react";
import { Search, Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

const fieldBase =
  "w-full rounded-md border border-input bg-card text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive";

const Input = React.forwardRef(({ className, type = "text", ...props }, ref) => (
  <input ref={ref} type={type} className={cn(fieldBase, "h-10 px-3", className)} {...props} />
));
Input.displayName = "Input";

const Label = ({ className, ...props }) => (
  <label className={cn("text-[13px] font-medium leading-[18px] text-foreground", className)} {...props} />
);

/** Search box with an icon. Needs an `aria-label` because it has no visible label. */
const SearchInput = React.forwardRef(({ className, wrapperClassName, ...props }, ref) => (
  <div className={cn("relative w-full", wrapperClassName)}>
    <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
    <Input ref={ref} type="search" className={cn("pl-9", className)} {...props} />
  </div>
));
SearchInput.displayName = "SearchInput";

/** Keeps the 10-digit number from typed or pasted text: "+91 98431 22075" → "9843122075". */
function toMobileDigits(text) {
  let d = String(text).replace(/\D/g, "");
  if (d.length > 10 && d.startsWith("91")) d = d.slice(2);
  else if (d.length > 10 && d.startsWith("0")) d = d.slice(1);
  return d.slice(0, 10);
}

/**
 * Indian mobile number: fixed +91 prefix, digits only, 10 digits.
 * `onChange` receives the normal input event, with non-digits already removed.
 */
const MobileInput = React.forwardRef(({ className, onChange, ...props }, ref) => (
  <div
    className={cn(
      "flex h-10 w-full overflow-hidden rounded-md border border-input bg-card focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring has-[[aria-invalid=true]]:border-destructive has-[:disabled]:opacity-50",
      className
    )}
  >
    <span aria-hidden="true" className="flex items-center border-r bg-muted px-3 text-sm font-medium text-muted-foreground">
      +91
    </span>
    <input
      ref={ref}
      type="tel"
      inputMode="numeric"
      autoComplete="tel-national"
      className="min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
      {...props}
      onChange={(e) => {
        const digits = toMobileDigits(e.target.value);
        if (digits !== e.target.value) e.target.value = digits;
        onChange?.(e);
      }}
    />
  </div>
));
MobileInput.displayName = "MobileInput";

/** Keeps whole rupees from typed or pasted text: "₹ 1,02,500.00" → "102500". */
const toRupeeDigits = (text) => String(text).replace(/\.\d*$/, "").replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 8);

/**
 * Whole rupees: fixed ₹ prefix, digits only, with lakh and crore commas while typing.
 * `value` is a string of digits; `onChange` receives that string, not the event.
 */
const MoneyInput = React.forwardRef(({ className, value, onChange, ...props }, ref) => {
  // Adding commas moves the text under the cursor, so the cursor is put back after the same digit.
  const [cursor, setCursor] = React.useState(null); // { el, digits }
  React.useLayoutEffect(() => {
    if (!cursor || document.activeElement !== cursor.el) return;
    let at = 0;
    for (let left = cursor.digits; left > 0 && at < cursor.el.value.length; at++) if (/\d/.test(cursor.el.value[at])) left--;
    cursor.el.setSelectionRange(at, at);
  }, [cursor]);
  return (
    <div
      className={cn(
        "flex h-10 w-full overflow-hidden rounded-md border border-input bg-card focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring has-[[aria-invalid=true]]:border-destructive has-[:disabled]:opacity-50",
        className
      )}
    >
      <span aria-hidden="true" className="flex items-center border-r bg-muted px-3 text-sm font-medium text-muted-foreground">₹</span>
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className="min-w-0 flex-1 bg-transparent px-3 text-right text-sm tabular-nums text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        {...props}
        value={value === "" || value == null ? "" : Number(value).toLocaleString("en-IN")}
        onChange={(e) => {
          const el = e.target;
          setCursor({ el, digits: el.value.slice(0, el.selectionStart).replace(/\D/g, "").length });
          onChange?.(toRupeeDigits(el.value));
        }}
      />
    </div>
  );
});
MoneyInput.displayName = "MoneyInput";

/**
 * Password box with a show/hide button. Props go to the <input>, so it works inside FormField.
 */
const PasswordInput = React.forwardRef(({ className, wrapperClassName, ...props }, ref) => {
  const [visible, setVisible] = React.useState(false);
  return (
    <div className={cn("relative", wrapperClassName)}>
      <Input ref={ref} type={visible ? "text" : "password"} className={cn("pr-11", className)} {...props} />
      <button
        type="button"
        className="absolute top-1/2 right-1 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        disabled={props.disabled}
        onClick={() => setVisible((v) => !v)}
      >
        {visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
      </button>
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";

export { Input, Label, SearchInput, MobileInput, MoneyInput, PasswordInput, toMobileDigits, fieldBase };
