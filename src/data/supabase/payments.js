import { supabase } from "./client";
import { all, run } from "./run";

const COLUMNS = `id, booking_id, kind, number, manual, party, amount, method, paid_on, note, created_at, created_by_role, cancelled_at, cancel_reason`;

export const payments = {
  /** Receipts, refunds and kept amounts of one booking (and its sale), oldest first. */
  forBooking: (bookingId) => run(supabase.from("payments").select(COLUMNS).eq("booking_id", bookingId).order("created_at")),

  /** What one booking (and its sale) has received, and what is due or to be paid back. */
  balance: (bookingId) => run(supabase.from("booking_money").select("*").eq("booking_id", bookingId).maybeSingle()),

  /** Every booking and sale with a balance due or money to pay back. */
  open: () =>
    all(() =>
      supabase.from("booking_money").select("*")
        .or("customer_due.gt.0,financier_due.gt.0,customer_refund.gt.0,financier_refund.gt.0")
        .order("booking_id")
    ),

  /** Receipts, refunds and kept amounts by payment date, newest first. */
  async list({ from, to }) {
    const rows = await all(() => {
      let q = supabase.from("payments").select(`${COLUMNS}, booking:bookings(status, customer:customers(name, mobile), retail:retails(id, invoice_no))`);
      if (from) q = q.gte("paid_on", from);
      if (to) q = q.lte("paid_on", to);
      return q.order("paid_on", { ascending: false }).order("created_at", { ascending: false }).order("id");
    });
    return rows.map(({ booking, ...p }) => {
      const retail = Array.isArray(booking?.retail) ? booking.retail[0] : booking?.retail;
      return {
        ...p,
        customerName: booking?.customer?.name ?? "",
        customerMobile: booking?.customer?.mobile ?? "",
        retailId: retail?.id ?? null,
        invoiceNo: retail?.invoiceNo ?? "",
      };
    });
  },

  /** Does this dealership type the numbers of its paper receipts? */
  manualNumbers: async (dealerId) =>
    Boolean((await run(supabase.from("dealers").select("manual_receipt_numbers").eq("id", dealerId).maybeSingle()))?.manualReceiptNumbers),
  setManualNumbers: (on) => run(supabase.rpc("set_manual_receipt_numbers", { p_on: on })),

  /** Gaps in the typed receipt numbers: [{ firstNo, lastNo, missing, afterOn, beforeOn }], latest first. */
  missingNumbers: () =>
    all(() => supabase.from("missing_receipt_numbers").select("first_no, last_no, missing, after_on, before_on").order("first_no", { ascending: false })),

  record: (bookingId, { party = "customer", amount, method, paidOn, note = null, receiptNo = null }) =>
    run(supabase.rpc("record_payment", { p_booking_id: bookingId, p_party: party, p_amount: amount, p_method: method, p_paid_on: paidOn, p_note: note, p_receipt_no: receiptNo })),

  refund: (bookingId, { party = "customer", amount, method, paidOn, keptAmount = 0, keptReason = null }) =>
    run(
      supabase.rpc("record_refund", {
        p_booking_id: bookingId, p_party: party, p_amount: amount, p_method: method, p_paid_on: paidOn,
        p_kept_amount: keptAmount, p_kept_reason: keptReason,
      })
    ),

  cancel: (paymentId, reason) => run(supabase.rpc("cancel_payment", { p_payment_id: paymentId, p_reason: reason })),
};
