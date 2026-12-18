import { toDataError } from "@/data/errors";
import { toCamel } from "@/data/mappers";

/** Await a Supabase call ({ data, error }), throw a DataError on failure, return camelCase data. */
export async function run(promise) {
  let result;
  try {
    result = await promise;
  } catch (e) {
    throw toDataError(e);
  }
  if (result?.error) throw toDataError(result.error);
  return toCamel(result?.data ?? null);
}
