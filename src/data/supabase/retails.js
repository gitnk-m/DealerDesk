import { supabase } from "./client";
import { run } from "./run";
import { toSnake } from "@/data/mappers";

const SELECT = `id, booking_id, vehicle_id, customer_id, invoice_no, retail_date, payment_method, financier_id,
  paperwork_status, insurer, policy_no, insurance_start, registration_no, status, returned_on, return_reason, created_at, version,
  nominee_name, nominee_relation, nominee_dob, rto_code,
  ex_showroom, insurance_amount, registration_amount, accessories_amount, discount_amount, exchange_amount,
  down_payment, finance_amount, on_road_price,
  customer:customers(name, mobile, address, pincode, guardian_relation, guardian_name, dob, aadhaar, pan, alt_mobile),
  booking:bookings(staff:staff_names(name)),
  financier:financiers(name),
  vehicle:vehicles(chassis_no, engine_no, colour, variant:variants(name, model:models(name, manufacturer:manufacturers(name))))`;

const flat = ({ customer, booking, financier, vehicle, ...r }) => ({
  ...r,
  customerName: customer?.name ?? "",
  customerMobile: customer?.mobile ?? "",
  customer: customer ?? null,
  staffName: booking?.staff?.name ?? "",
  financierName: financier?.name ?? "",
  chassisNo: vehicle?.chassisNo ?? "",
  engineNo: vehicle?.engineNo ?? "",
  colour: vehicle?.colour ?? "",
  modelName: vehicle?.variant?.model ? `${vehicle.variant.model.manufacturer?.name ?? ""} ${vehicle.variant.model.name}`.trim() : "",
  variantName: vehicle?.variant?.name ?? "",
});

/** Sale details as the database takes them. Dates are "YYYY-MM-DD"; PAN and secondary mobile may be empty. */
const detailsPayload = (d) => ({
  address: d.address,
  pincode: d.pincode,
  guardian_relation: d.guardianRelation,
  guardian_name: d.guardianName,
  dob: d.dob,
  aadhaar: d.aadhaar,
  pan: d.pan || null,
  alt_mobile: d.altMobile || null,
  nominee_name: d.nomineeName,
  nominee_relation: d.nomineeRelation,
  nominee_dob: d.nomineeDob,
  rto_code: d.rtoCode,
});

export const retails = {
  /** Every sale of the dealership, newest first. Returned ones included. */
  async list() {
    const rows = await run(supabase.from("retails").select(SELECT).is("deleted_at", null).order("retail_date", { ascending: false }));
    return rows.map(flat);
  },

  /** A sale's service schedule, with its status (upcoming / due / overdue / done / skipped / cancelled). */
  services: (retailId) =>
    run(
      supabase.from("vehicle_services_view")
        .select("id, seq, name, service_type, due_on, due_after_km, outcome, done_on, km_reading, status")
        .eq("retail_id", retailId).is("deleted_at", null).order("seq")
    ),

  /** Retail a booking that has a vehicle blocked. Returns the retail id. Finance needs a financier. Details are required. */
  record: (bookingId, { invoiceNo, retailDate, paymentMethod, financierId = null, details, amounts }) =>
    run(
      supabase.rpc("record_retail", {
        p_booking_id: bookingId,
        p_invoice_no: invoiceNo,
        p_retail_date: retailDate,
        p_payment_method: paymentMethod,
        p_financier_id: financierId,
        p_details: detailsPayload(details),
        p_amounts: toSnake(amounts),
      })
    ),

  /** Correct the amounts of an active sale (with a reason), or add them to a sale from before version 2. */
  saveAmounts: (retailId, amounts, reason = null) =>
    run(supabase.rpc("save_sale_amounts", { p_retail_id: retailId, p_amounts: toSnake(amounts), p_reason: reason })),

  /** Add or correct the customer and nominee details of an active sale. */
  saveDetails: (retailId, details) =>
    run(supabase.rpc("save_sale_details", { p_retail_id: retailId, p_details: detailsPayload(details) })),

  saveInsurance: (retailId, { insurer, policyNo, insuranceStart }) =>
    run(supabase.rpc("save_insurance", { p_retail_id: retailId, p_insurer: insurer, p_policy_no: policyNo, p_insurance_start: insuranceStart })),

  saveRegistration: (retailId, registrationNo) =>
    run(supabase.rpc("save_registration", { p_retail_id: retailId, p_registration_no: registrationNo })),

  /** Admin only: the customer gave the bike back. It returns to stock; pending services are cancelled. */
  returnFromCustomer: (retailId, returnedOn, reason) =>
    run(supabase.rpc("return_retail", { p_retail_id: retailId, p_returned_on: returnedOn, p_reason: reason })),
};
