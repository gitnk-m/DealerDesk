// Money in bike sales (docs/V2_SALE_MONEY.md). Whole rupees. No React, no Supabase.
// The database works out the balances and checks everything again (20261224000300_sale_money.sql).

export const METHODS = Object.freeze({ cash: "Cash", upi: "UPI", card: "Card", bank_transfer: "Bank transfer", cheque: "Cheque" });
export const PARTIES = Object.freeze({ customer: "Customer", financier: "Financier" });

/** The price breakup, in the order it is typed and shown. Discount and exchange are taken off. */
export const PRICE_FIELDS = Object.freeze([
  { key: "exShowroom", label: "Ex-showroom price", required: true },
  { key: "insuranceAmount", label: "Insurance" },
  { key: "registrationAmount", label: "Registration charges" },
  { key: "accessoriesAmount", label: "Accessories" },
  { key: "discountAmount", label: "Discount" },
]);

const n = (v) => Number(v) || 0;

/** Typed amounts (strings of digits) of a sale, or blank ones. */
export const amountsFrom = (sale) =>
  Object.fromEntries(
    [...PRICE_FIELDS.map((f) => f.key), "exchangeAmount", "downPayment"].map((k) => [k, sale?.[k] == null ? "" : String(sale[k])])
  );

/** What the typed amounts come to. financeAmount is what is left for the financier. */
export function priceOf(v, method) {
  const onRoad = n(v.exShowroom) + n(v.insuranceAmount) + n(v.registrationAmount) + n(v.accessoriesAmount) - n(v.discountAmount);
  const toPay = onRoad - n(v.exchangeAmount);
  const financeAmount = method === "finance" ? toPay - n(v.downPayment) : null;
  return { onRoad, toPay, financeAmount, customerShare: method === "finance" ? n(v.downPayment) : toPay };
}

/** { field: message } for the price breakup. `advance`: already received on the booking, at retail only. */
export function validateAmounts(v, method, { advance = 0, format = String } = {}) {
  const e = {};
  const p = priceOf(v, method);
  if (!n(v.exShowroom)) e.exShowroom = "Enter the ex-showroom price.";
  else if (p.onRoad <= 0) e.discountAmount = "The discount can't be as much as the whole price.";
  else if (p.toPay < 0) e.exchangeAmount = "The exchange amount can't be more than the on-road price.";
  else if (method === "finance" && v.downPayment === "") e.downPayment = "Enter the down payment. Type 0 if there is none.";
  else if (method === "finance" && p.financeAmount <= 0) e.downPayment = "The down payment leaves nothing for the financier.";
  else if (advance > p.customerShare) {
    e[method === "finance" ? "downPayment" : "exShowroom"] = `The advance of ${format(advance)} is more than the customer has to pay.`;
  }
  return e;
}

/** Typed amounts as the data layer takes them: whole numbers. */
export function toAmounts(v, method) {
  const out = Object.fromEntries([...PRICE_FIELDS.map((f) => f.key), "exchangeAmount"].map((k) => [k, n(v[k])]));
  return method === "finance" ? { ...out, downPayment: n(v.downPayment), financeAmount: priceOf(v, method).financeAmount } : out;
}
