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

const PAGE = 1000; // the most rows Supabase returns at once

/** Every row of a list that can grow past one page. `query` makes the query afresh, with a fixed order. */
export async function all(query) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const page = await run(query().range(from, from + PAGE - 1));
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}
