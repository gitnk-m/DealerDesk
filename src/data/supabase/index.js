import { isConfigured } from "./client";
import { auth } from "./auth";
import { me } from "./me";

/** @type {import("../contract").DataProvider} */
export const supabaseProvider = { configured: isConfigured, auth, me };
