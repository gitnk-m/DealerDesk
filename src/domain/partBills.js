// Counter sales of spare parts (docs/V2_PLAN.md, section 2.3). Whole rupees. No React, no Supabase.
// The database checks everything again (20261225000300_parts_sales.sql).
import { METHODS } from "./money";
import { formatQty, parseQty, qtyHelp } from "./parts";

export const BILL_METHODS = Object.freeze({ cash: METHODS.cash, upi: METHODS.upi, card: METHODS.card });
export const RETURN_DAYS = 7; // after this, only the Admin takes parts back

/** What a line comes to: whole rupees, at least one. */
export const lineAmount = (price, qty) => Math.max(Math.round(Number((price * qty).toFixed(4))), 1);

/** "paid" | "part" (some came back) | "returned" */
export const billState = (b) => (b.fullyReturned ? "returned" : b.returns.length ? "part" : "paid");

/** What can still come back on a line. */
export const canComeBack = (l) => Number((l.quantity - l.returned).toFixed(2));

/** The money for `qty` more coming back, from the amount on the bill: returning everything gives back exactly what was paid. */
export function returnAmount(l, qty) {
  const upTo = (q) => Math.round(Number(((l.amount * q) / l.quantity).toFixed(4)));
  return upTo(l.returned + qty) - upTo(l.returned);
}

/** Message for a typed quantity on a sale line, or "". */
export function saleQtyError(text, part) {
  const qty = parseQty(text, part?.unit);
  if (!qty) return qtyHelp(part?.unit);
  if (part && qty > part.stock) return part.stock > 0 ? `Only ${formatQty(part.stock, part.unit)} in stock.` : "Out of stock.";
  return "";
}

/** The money taken in, per method: [{ method, label, amount }], less what was given back the same way. */
export function takings(bills, returns) {
  const sum = (rows, method) => rows.filter((r) => r.method === method).reduce((t, r) => t + r.total, 0);
  return Object.entries(BILL_METHODS).map(([method, label]) => ({ method, label, amount: sum(bills, method) - sum(returns, method) }));
}

/** The bill as text for WhatsApp. */
export function billText(b, dealerName, { money, date }) {
  return [
    `*${dealerName}*`,
    `Parts bill ${b.number}, ${date(b.soldOn)}`,
    `Customer: ${b.customerName ?? "Walk-in customer"}`,
    "",
    ...b.lines.map((l, i) => `${i + 1}. ${l.name} (${l.partNo})\n${formatQty(l.quantity, l.unit)} x ${money(l.price)} = ${money(l.amount)}`),
    "",
    `*Total: ${money(b.total)}*`,
    `Paid by ${BILL_METHODS[b.method]}`,
    ...b.returns.map((r) => `Returned ${date(r.returnedOn)}: ${r.lines.map((l) => `${l.name}, ${formatQty(l.quantity, l.unit)}`).join("; ")}. ${money(r.total)} given back.`),
  ].join("\n");
}
