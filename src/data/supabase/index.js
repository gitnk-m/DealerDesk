import { isConfigured } from "./client";
import { auth } from "./auth";
import { me } from "./me";
import { dealers } from "./dealers";
import { users } from "./users";

/** @type {import("../contract").DataProvider} */
export const supabaseProvider = { configured: isConfigured, auth, me, dealers, users };
