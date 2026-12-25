import { supabase } from "./client";
import { all, run } from "./run";
import { toSnake } from "@/data/mappers";

const CARD = `id, number, vehicle_id, bike_id, registration_no, chassis_no, model_name, colour, sold_on, customer_name, customer_mobile, km_reading, job_type,
  complaints, promised_at, notes, status, labour, parts_total, total, method, bill_no, delivered_on, delivered_by_role, cancelled_on, cancel_reason,
  created_at, created_by_role, version, service_id,
  service:vehicle_services!job_cards_service_fk(name),
  work:job_card_work(id, text),
  parts:job_card_parts(part_id, quantity, price, under_warranty, amount, added_at, part:parts(part_no, name, unit))`;

const toCard = ({ work, parts, service, ...c }) => ({
  ...c,
  serviceName: service?.name ?? null,
  work: work.sort((a, z) => a.id - z.id),
  parts: parts
    .sort((a, z) => a.addedAt.localeCompare(z.addedAt))
    .map(({ part, addedAt: _, ...l }) => ({ ...l, partNo: part.partNo, name: part.name, unit: part.unit })),
});
const call = (name, args) => run(supabase.rpc(name, args));

export const jobCards = {
  /** Every bike in the workshop, the one promised first on top. */
  async active() {
    const rows = await all(() =>
      supabase.from("job_cards").select(CARD).in("status", ["open", "in_progress", "ready"]).order("promised_at").order("id")
    );
    return rows.map(toCard);
  },
  /** status "delivered" or "cancelled": by that date, newest first. */
  async closed({ status, from, to }) {
    const day = status === "delivered" ? "delivered_on" : "cancelled_on";
    const rows = await all(() => {
      let q = supabase.from("job_cards").select(CARD).eq("status", status);
      if (from) q = q.gte(day, from);
      if (to) q = q.lte(day, to);
      return q.order(day, { ascending: false }).order("number", { ascending: false });
    });
    return rows.map(toCard);
  },
  get: async (id) => {
    const c = await run(supabase.from("job_cards").select(CARD).eq("id", id).maybeSingle());
    return c && toCard(c);
  },
  /** Earlier delivered job cards of the same bike, newest first. */
  visits: ({ id, vehicleId, bikeId }) =>
    run(
      supabase.from("job_cards").select("id, number, job_type, km_reading, delivered_on")
        .eq(vehicleId ? "vehicle_id" : "bike_id", vehicleId ?? bikeId).eq("status", "delivered").neq("id", id)
        .order("number", { ascending: false }).limit(20)
    ),

  findBikes: (text) => call("find_bikes", { p_query: text }),
  open: ({ bike, mobile, name = null, km, type, complaints, promisedAt, serviceId = null }) =>
    call("open_job_card", {
      p_bike: toSnake(bike), p_mobile: mobile, p_name: name, p_km: km, p_type: type, p_complaints: complaints, p_promised_at: promisedAt.toISOString(),
      p_service_id: serviceId,
    }),
  update: (id, version, { km, type, complaints, promisedAt, serviceId = null }) =>
    call("update_job_card", {
      p_id: id, p_version: version, p_km: km, p_type: type, p_complaints: complaints, p_promised_at: promisedAt.toISOString(), p_service_id: serviceId,
    }),
  setNotes: (id, notes) => call("set_job_card_notes", { p_id: id, p_notes: notes }),
  addWork: (id, text) => call("add_job_card_work", { p_id: id, p_text: text }),
  removeWork: (id, workId) => call("remove_job_card_work", { p_id: id, p_work_id: workId }),
  /** The whole quantity on the job card; 0 takes the part off. */
  setPart: (id, { partId, quantity, underWarranty = false }) =>
    call("set_job_card_part", { p_id: id, p_part_id: partId, p_quantity: quantity, p_under_warranty: underWarranty }),
  move: (id, status) => call("move_job_card", { p_id: id, p_status: status }),
  deliver: (id, { labour, total, method = null, billNo = null }) =>
    call("deliver_job_card", { p_id: id, p_labour: labour, p_total: total, p_method: method, p_bill_no: billNo }),
  cancel: (id, reason) => call("cancel_job_card", { p_id: id, p_reason: reason }),
  reopen: (id, reason) => call("reopen_job_card", { p_id: id, p_reason: reason }),
};
