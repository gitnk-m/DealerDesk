import { supabase } from "./client";
import { run } from "./run";
import { DataError } from "@/data/errors";

const conflict = (label) => new DataError(`This ${label} was changed by someone else. Close this and try again.`, { code: "conflict" });
const duplicate = (label) => (e) => {
  if (e?.code === "23505") throw new DataError(`A ${label} with this name already exists here.`, { code: "duplicate" });
  throw e;
};

async function updateRow(table, label, id, version, changes) {
  const rows = await run(supabase.from(table).update(changes).eq("id", id).eq("version", version).select("id, version"));
  if (!rows?.length) throw conflict(label);
  return rows[0];
}

const toServicesJson = (services) =>
  services.map((s) => ({
    name: s.name,
    due_after_days: s.dueAfterDays,
    due_after_km: s.dueAfterKm ?? null,
    service_type: s.serviceType,
  }));

export const catalogue = {
  /**
   * The whole catalogue as a tree, without hidden entries:
   * [{ id, name, version, models: [{ id, name, version, services: [...], variants: [...] }] }]
   */
  async tree() {
    const [makers, models, services, variants] = await Promise.all([
      run(supabase.from("manufacturers").select("id, name, version").is("deleted_at", null).order("name")),
      run(supabase.from("models").select("id, manufacturer_id, name, version").is("deleted_at", null).order("name")),
      run(supabase.from("model_services").select("id, model_id, seq, name, due_after_days, due_after_km, service_type")
        .is("deleted_at", null).order("seq")),
      run(supabase.from("variants").select("id, model_id, name, version").is("deleted_at", null).order("name")),
    ]);
    const byModel = (rows) => rows.reduce((m, r) => ((m[r.modelId] ??= []).push(r), m), {});
    const servicesOf = byModel(services);
    const variantsOf = byModel(variants);
    return makers.map((mk) => ({
      ...mk,
      models: models
        .filter((mo) => mo.manufacturerId === mk.id)
        .map((mo) => ({ ...mo, services: servicesOf[mo.id] ?? [], variants: variantsOf[mo.id] ?? [] })),
    }));
  },

  createManufacturer: (dealerId, name) =>
    run(supabase.from("manufacturers").insert({ dealer_id: dealerId, name }).select("id").single()).catch(duplicate("manufacturer")),
  renameManufacturer: (id, version, name) => updateRow("manufacturers", "manufacturer", id, version, { name }).catch(duplicate("manufacturer")),
  hideManufacturer: (id, version) => updateRow("manufacturers", "manufacturer", id, version, { deleted_at: new Date().toISOString() }),

  /** A model is always saved with its service schedule. */
  createModel: ({ manufacturerId, name, services }) =>
    run(supabase.rpc("create_model", { p_manufacturer_id: manufacturerId, p_name: name, p_services: toServicesJson(services) }))
      .catch(duplicate("model")),
  renameModel: (id, version, name) => updateRow("models", "model", id, version, { name }).catch(duplicate("model")),
  /** Applies to vehicles retailed from now on; services already scheduled stay as they are. */
  setModelServices: (modelId, services) =>
    run(supabase.rpc("set_model_services", { p_model_id: modelId, p_services: toServicesJson(services) })),
  hideModel: (id, version) => updateRow("models", "model", id, version, { deleted_at: new Date().toISOString() }),

  createVariant: (dealerId, { modelId, name }) =>
    run(supabase.from("variants").insert({ dealer_id: dealerId, model_id: modelId, name }).select("id").single()).catch(duplicate("variant")),
  renameVariant: (id, version, name) => updateRow("variants", "variant", id, version, { name }).catch(duplicate("variant")),
  hideVariant: (id, version) => updateRow("variants", "variant", id, version, { deleted_at: new Date().toISOString() }),
};
