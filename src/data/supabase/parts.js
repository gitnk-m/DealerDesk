import { supabase } from "./client";
import { all, run } from "./run";
import { toSnake } from "@/data/mappers";

const RECEIPT = `id, invoice_no, received_on, created_at, created_by_role, cancelled_at, cancel_reason,
  vendor:vendors(name), lines:part_receipt_lines(quantity, part:parts(id, part_no, name, unit))`;

const toReceipt = ({ vendor, lines, ...r }) => ({
  ...r,
  vendorName: vendor?.name ?? "",
  lines: lines
    .map(({ quantity, part }) => ({ quantity, partId: part.id, partNo: part.partNo, name: part.name, unit: part.unit }))
    .sort((a, b) => a.name.localeCompare(b.name)),
});

export const parts = {
  /** The whole parts list, hidden ones too, by name. */
  async list() {
    const rows = await all(() =>
      supabase.from("parts")
        .select("id, part_no, name, category, model_ids, unit, location, reorder_level, price, stock, deleted_at, version")
        .order("name").order("id")
    );
    return rows.map(({ deletedAt, ...p }) => ({ ...p, hidden: Boolean(deletedAt) }));
  },

  /** Every stock movement of a part, newest first. The receipt is empty for a login that can't see receipts. */
  async history(partId) {
    const rows = await all(() =>
      supabase.from("part_movements")
        .select("id, kind, quantity, stock_after, note, created_at, created_by_role, receipt:part_receipts(id, invoice_no, vendor:vendors(name)), bill:part_bills(id, number, customer_name), job:job_cards(id, number, registration_no, chassis_no)")
        .eq("part_id", partId).order("id", { ascending: false })
    );
    return rows.map(({ receipt, bill, job, ...m }) => ({ ...m, jobCardNo: job?.number ?? null, bikeNo: job ? job.registrationNo ?? job.chassisNo : "", billNo: bill?.number ?? null, customerName: bill?.customerName ?? "", receiptId: receipt?.id ?? null, invoiceNo: receipt?.invoiceNo ?? "", vendorName: receipt?.vendor?.name ?? "" }));
  },

  create: (part, opening = 0) => run(supabase.rpc("create_part", { p_part: toSnake(part), p_opening: opening })),
  update: (id, version, part) => run(supabase.rpc("update_part", { p_id: id, p_version: version, p_part: toSnake(part) })),
  setHidden: (id, hidden) => run(supabase.rpc("set_part_hidden", { p_id: id, p_hidden: hidden })),

  /** Only the price. oldPrice is the one shown, so a change made meanwhile isn't lost. */
  setPrice: (id, oldPrice, price) => run(supabase.rpc("set_part_price", { p_id: id, p_old_price: oldPrice, p_price: price })),

  /** One delivery: lines = [{ partId, quantity }], prices = [{ partId, oldPrice, price }] that change. Saved together or not at all. */
  receive: ({ vendorId, invoiceNo, receivedOn, lines, prices = [] }) =>
    run(supabase.rpc("receive_parts", { p_vendor_id: vendorId, p_invoice_no: invoiceNo, p_received_on: receivedOn, p_lines: toSnake(lines), ...(prices.length && { p_prices: toSnake(prices) }) })),

  /** Receipts by date received, newest first. */
  async receipts({ from, to }) {
    const rows = await all(() => {
      let q = supabase.from("part_receipts").select(RECEIPT);
      if (from) q = q.gte("received_on", from);
      if (to) q = q.lte("received_on", to);
      return q.order("received_on", { ascending: false }).order("created_at", { ascending: false }).order("id");
    });
    return rows.map(toReceipt);
  },
  receipt: async (id) => {
    const r = await run(supabase.from("part_receipts").select(RECEIPT).eq("id", id).maybeSingle());
    return r && toReceipt(r);
  },
  cancelReceipt: (id, reason) => run(supabase.rpc("cancel_part_receipt", { p_id: id, p_reason: reason })),

  /** kind "count": quantity is what was counted. "damaged", "lost", "vendor_return": how many went. */
  adjust: (id, { kind, quantity, note = null }) => run(supabase.rpc("adjust_part", { p_id: id, p_kind: kind, p_quantity: quantity, p_note: note })),

  /** [{ partId, vendorId }]: who last supplied each part. */
  lastVendors: () => all(() => supabase.from("part_last_vendor").select("part_id, vendor_id").order("part_id")),
};
