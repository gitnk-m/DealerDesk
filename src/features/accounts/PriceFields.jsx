import * as React from "react";
import { FormField } from "@/components/ui/form-field";
import { MoneyInput } from "@/components/ui/input";
import { PRICE_FIELDS, priceOf } from "@/domain/money";
import { cn, formatINR } from "@/lib/utils";

export const AMOUNT_FIELDS = [...PRICE_FIELDS.map((f) => f.key), "exchangeAmount", "downPayment"];

/** One line of a price summary: label left, amount right. */
export function MoneyLine({ label, amount, minus = false, strong = false, className }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-1.5 text-sm", strong && "font-semibold", className)}>
      <dt className={strong ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd className="whitespace-nowrap tabular-nums">{minus && amount > 0 ? "− " : ""}{formatINR(amount)}</dd>
    </div>
  );
}

/** The price breakup of a sale as typed, with the on-road price worked out below. Used at retail and to correct a sale. */
export function PriceFields({ values, set, errors, method, idPrefix, advance = 0 }) {
  const p = priceOf(values, method);
  const field = (key, label, extra = {}) => (
    <FormField key={key} label={label} error={errors[key]} id={`${idPrefix}${key}`} {...extra}>
      <MoneyInput value={values[key]} onChange={set(key)} placeholder="0" />
    </FormField>
  );
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {PRICE_FIELDS.map((f) => field(f.key, f.label, { required: f.required, optional: !f.required }))}
        {field("exchangeAmount", "Exchange amount", { optional: true, hint: "Value of the old bike, if any" })}
        {method === "finance" && field("downPayment", "Down payment", { required: true, hint: "What the customer pays. The financier pays the rest." })}
      </div>
      <dl aria-live="polite" className="rounded-md bg-muted px-3 py-1.5">
        <MoneyLine label="On-road price" amount={Math.max(p.onRoad, 0)} strong />
        {Number(values.exchangeAmount) > 0 && <MoneyLine label="Less exchange" amount={Number(values.exchangeAmount)} minus />}
        {method === "finance" && <MoneyLine label="Finance amount" amount={Math.max(p.financeAmount, 0)} />}
        {advance > 0 && <MoneyLine label="Advance received" amount={advance} minus />}
        {(advance > 0 || method === "finance" || Number(values.exchangeAmount) > 0) && (
          <MoneyLine label="Customer has to pay" amount={Math.max(p.customerShare - advance, 0)} strong />
        )}
      </dl>
    </>
  );
}
