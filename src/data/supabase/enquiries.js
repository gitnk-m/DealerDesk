import { supabase } from "./client";
import { run } from "./run";
import { DataError } from "@/data/errors";

const SELECT = `id, customer_id, model_id, variant_id, colour, source, status, lost_reason, next_follow_up_on,
  closed_at, staff_name_id, created_at, version,
  customer:customers(name, mobile),
  staff:staff_names(name),
  model:models(name, manufacturer:manufacturers(name)),
  variant:variants(name)`;

/** Flatten the joined names so screens get one plain object per enquiry. */
const flat = ({ customer, staff, model, variant, ...e }) => ({
  ...e,
  customerName: customer?.name ?? "",
  customerMobile: customer?.mobile ?? "",
  staffName: staff?.name ?? "",
  modelName: model ? `${model.manufacturer?.name ?? ""} ${model.name}`.trim() : "",
  variantName: variant?.name ?? "",
});

export const enquiries = {
  /** Every enquiry of the dealership, newest first. */
  async list() {
    const rows = await run(supabase.from("enquiries").select(SELECT).is("deleted_at", null).order("created_at", { ascending: false }));
    return rows.map(flat);
  },

  /** The follow-up log of one enquiry, newest first. */
  followUps: (enquiryId) =>
    run(
      supabase.from("follow_ups").select("id, outcome, note, next_follow_up_on, created_at, created_by_role")
        .eq("enquiry_id", enquiryId).order("created_at", { ascending: false })
    ),

  /** Is this mobile number new, or already a customer? */
  checkMobile: (mobile) => run(supabase.rpc("check_customer_mobile", { p_mobile: mobile })),

  /** Save a new customer (or use customerId) and the enquiry together. Returns the enquiry id. */
  create: ({ customerId = null, customer = null, modelId, variantId = null, colour = null, source, nextFollowUpOn, staffNameId = null }) =>
    run(
      supabase.rpc("create_enquiry", {
        p_customer_id: customerId,
        p_customer: customer,
        p_model_id: modelId,
        p_variant_id: variantId,
        p_colour: colour,
        p_source: source,
        p_next_follow_up_on: nextFollowUpOn,
        p_staff_name_id: staffNameId,
      })
    ),

  /** Change what an open enquiry is about: model, variant, colour, source, and who handles it. */
  async update(id, version, { modelId, variantId = null, colour = null, source, staffNameId = null }) {
    const rows = await run(
      supabase.from("enquiries").update({ model_id: modelId, variant_id: variantId, colour, source, staff_name_id: staffNameId })
        .eq("id", id).eq("version", version).select("id")
    );
    if (!rows?.length) throw new DataError("This enquiry was changed by someone else. Close this and try again.", { code: "conflict" });
  },

  /** outcome "follow_up" needs nextFollowUpOn; "lost" needs lostReason. */
  logFollowUp: (enquiryId, { note, outcome, nextFollowUpOn = null, lostReason = null }) =>
    run(
      supabase.rpc("log_enquiry_follow_up", {
        p_enquiry_id: enquiryId,
        p_note: note,
        p_outcome: outcome,
        p_next_follow_up_on: nextFollowUpOn,
        p_lost_reason: lostReason,
      })
    ),
};
