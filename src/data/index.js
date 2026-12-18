// The app's single entry point to data. Screens import { data } from "@/data".
// VITE_DATA_PROVIDER chooses the backend; see ./contract.js for what each must provide.
import { supabaseProvider } from "./supabase";

const providers = { supabase: supabaseProvider };
const name = import.meta.env.VITE_DATA_PROVIDER || "supabase";

if (!providers[name]) {
  throw new Error(`Unknown VITE_DATA_PROVIDER "${name}". Available: ${Object.keys(providers).join(", ")}`);
}

/** @type {import("./contract").DataProvider} */
export const data = providers[name];
export { DataError } from "./errors";
