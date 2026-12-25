import { supabase } from "./client";
import { run } from "./run";
import { toSnake } from "@/data/mappers";
import { DataError } from "@/data/errors";

/**
 * Vendors, financiers and staff names work the same way: a per-dealer list the Admin keeps,
 * where "remove" hides the entry (deleted_at) so past records keep its name.
 */
function partnerTable(table, fields, label) {
  const columns = ["id", "dealer_id", ...fields.map((f) => f.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)), "deleted_at", "version"].join(", ");
  const pick = (input) => toSnake(Object.fromEntries(fields.filter((k) => k in input).map((k) => [k, input[k]])));
  const duplicate = (e) =>
    e?.code === "23505" ? new DataError(`A ${label} with this name is already on your list.`, { code: "duplicate" }) : e;

  const update = async (id, version, changes) => {
    const rows = await run(supabase.from(table).update(changes).eq("id", id).eq("version", version).select(columns));
    if (!rows?.length) throw new DataError(`This ${label} was changed by someone else. Close this and try again.`, { code: "conflict" });
    return rows[0];
  };

  return {
    /** Every entry, hidden ones too (hidden: true), by name. */
    async list() {
      const rows = await run(supabase.from(table).select(columns).order("name"));
      return rows.map(({ deletedAt, ...r }) => ({ ...r, hidden: Boolean(deletedAt) }));
    },
    async create(dealerId, input) {
      try {
        return await run(supabase.from(table).insert({ dealer_id: dealerId, ...pick(input) }).select(columns).single());
      } catch (e) {
        throw duplicate(e);
      }
    },
    async update(id, version, input) {
      try {
        return await update(id, version, pick(input));
      } catch (e) {
        throw duplicate(e);
      }
    },
    hide: (id, version) => update(id, version, { deleted_at: new Date().toISOString() }),
    restore: async (id, version) => {
      try {
        return await update(id, version, { deleted_at: null });
      } catch (e) {
        throw duplicate(e);
      }
    },
  };
}

export const vendors = partnerTable("vendors", ["name", "contactPerson", "mobile", "city", "gstin", "notes", "suppliesParts"], "vendor");
export const financiers = partnerTable("financiers", ["name", "contactPerson", "mobile", "city", "notes"], "financier");
/** People who handle enquiries and bookings: names only, without logins. */
export const staffNames = partnerTable("staff_names", ["name"], "person");
