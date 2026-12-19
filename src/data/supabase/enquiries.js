import { supabase } from "./client";
import { run } from "./run";

const SELECT = `id, customer_id, owner_id, model_id, variant_id, colour, source, status, lost_reason, next_follow_up_on,
  closed_at, created_at, version,
  customer:customers(name, mobile),
  owner:profiles(full_name),
  model:models(name, manufacturer:manufacturers(name)),
  variant:variants(name)`;

/** Flatten the joined names so screens get one plain object per enquiry. */
const flat = ({ customer, owner, model, variant, ...e }) => ({
  ...e,
  customerName: customer?.name ?? "",
  customerMobile: customer?.mobile ?? "",
  ownerName: owner?.fullName ?? "",
  modelName: model ? `${model.manufacturer?.name ?? ""} ${model.name}`.trim() : "",
  variantName: variant?.name ?? "",
});

export const enquiries = {
  /** Enquiries the user may see (an executive: their own; an admin: everyone's), newest first. */
  async list() {
    const rows = await run(supabase.from("enquiries").select(SELECT).is("deleted_at", null).order("created_at", { ascending: false }));
    return rows.map(flat);
  },

  /** The follow-up log of one enquiry, newest first. */
  followUps: (enquiryId) =>
    run(
      supabase.from("follow_ups").select("id, outcome, note, next_follow_up_on, created_at")
        .eq("enquiry_id", enquiryId).order("created_at", { ascending: false })
    ),

  /** Is this mobile number new, one of my customers, or another executive's (no details then)? */
  checkMobile: (mobile) => run(supabase.rpc("check_customer_mobile", { p_mobile: mobile })),

  /** Save a new customer (or use customerId) and the enquiry together. Returns the enquiry id. */
  create: ({ customerId = null, customer = null, modelId, variantId = null, colour = null, source, nextFollowUpOn }) =>
    run(
      supabase.rpc("create_enquiry", {
        p_customer_id: customerId,
        p_customer: customer,
        p_model_id: modelId,
        p_variant_id: variantId,
        p_colour: colour,
        p_source: source,
        p_next_follow_up_on: nextFollowUpOn,
      })
    ),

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
