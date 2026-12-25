import { supabase } from "./client";
import { run } from "./run";

export const dashboard = {
  /** Admin only: every figure of the Admin's dashboard, counted by the database. months: 1, 3 or 6, for the charts. */
  admin: (months) => run(supabase.rpc("admin_dashboard", { p_months: months })),

  /** Customers by mobile, bikes by registration or chassis number: { customers, bikes, more }, as search() in src/domain/search.js. */
  search: (text) => run(supabase.rpc("dashboard_search", { p_query: text })),
};
