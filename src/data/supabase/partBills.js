import { supabase } from "./client";
import { all, run } from "./run";
import { toSnake } from "@/data/mappers";

const BILL = `id, number, manual, customer_name, customer_mobile, sold_on, method, total, fully_returned, created_at, created_by_role,
  lines:part_bill_lines(quantity, price, amount, part:parts(id, part_no, name, unit)),
  returns:part_returns(id, returned_on, reason, method, total, created_at, created_by_role, lines:part_return_lines(part_id, quantity, amount))`;

function toBill({ lines, returns, ...b }) {
  const sold = lines
    .map(({ part, ...l }) => ({
      ...l,
      partId: part.id, partNo: part.partNo, name: part.name, unit: part.unit,
      returned: returns.flatMap((r) => r.lines).filter((x) => x.partId === part.id).reduce((t, x) => t + x.quantity, 0),
    }))
    .sort((a, z) => a.name.localeCompare(z.name));
  const about = Object.fromEntries(sold.map((l) => [l.partId, { name: l.name, unit: l.unit }]));
  return {
    ...b,
    lines: sold,
    returns: returns
      .map((r) => ({ ...r, lines: r.lines.map((l) => ({ ...l, ...about[l.partId] })) }))
      .sort((a, z) => a.createdAt.localeCompare(z.createdAt)),
    returnedTotal: returns.reduce((t, r) => t + r.total, 0),
  };
}
const between = (q, column, { from, to }) => {
  if (from) q = q.gte(column, from);
  return to ? q.lte(column, to) : q;
};

export const partBills = {
  /** Bills by date of sale, newest first. */
  async list(range) {
    const rows = await all(() =>
      between(supabase.from("part_bills").select(BILL), "sold_on", range)
        .order("sold_on", { ascending: false }).order("created_at", { ascending: false }).order("id")
    );
    return rows.map(toBill);
  },
  get: async (id) => {
    const b = await run(supabase.from("part_bills").select(BILL).eq("id", id).maybeSingle());
    return b && toBill(b);
  },
  /** Money given back in these dates, also for older bills. */
  returns: (range) => all(() => between(supabase.from("part_returns").select("id, method, total, returned_on"), "returned_on", range).order("id")),

  /** The name of the customer with this mobile number, or null. */
  customerName: (mobile) => run(supabase.rpc("part_customer_name", { p_mobile: mobile })),

  /** One counter sale: lines = [{ partId, quantity }]. No mobile: a walk-in customer. Returns the bill's id. */
  sell: ({ lines, total, method, soldOn, mobile = null, name = null, billNo = null }) =>
    run(
      supabase.rpc("sell_parts", {
        p_lines: toSnake(lines), p_total: total, p_method: method, p_sold_on: soldOn, p_mobile: mobile, p_name: name, p_bill_no: billNo,
      })
    ),
  takeBack: (id, { lines, method, reason }) =>
    run(supabase.rpc("return_parts", { p_bill_id: id, p_lines: toSnake(lines), p_method: method, p_reason: reason })),

  /** Does this dealership type the numbers of its paper bills? */
  manualNumbers: async (dealerId) =>
    Boolean((await run(supabase.from("dealers").select("manual_bill_numbers").eq("id", dealerId).maybeSingle()))?.manualBillNumbers),
  setManualNumbers: (on) => run(supabase.rpc("set_manual_bill_numbers", { p_on: on })),
  missingNumbers: () =>
    all(() => supabase.from("missing_bill_numbers").select("first_no, last_no, missing, after_on, before_on").order("first_no", { ascending: false })),
};
