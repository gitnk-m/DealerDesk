import { supabase } from "./client";
import { run } from "./run";

const DEALER_COLUMNS = "id, name, city, subscription_start, subscription_end, is_trial, suspended";

export const me = {
  /** The signed-in user's profile, their dealer and its subscription status. */
  async get(userId) {
    const profile = await run(
      supabase.from("profiles").select("id, dealer_id, role, full_name, email, mobile, active").eq("id", userId).maybeSingle()
    );
    if (!profile || !profile.dealerId) return { profile, dealer: null, subscription: null };
    const [dealer, subscription, modules] = await Promise.all([
      run(supabase.from("dealers").select(DEALER_COLUMNS).eq("id", profile.dealerId).maybeSingle()),
      run(supabase.rpc("subscription_status", { p_dealer_id: profile.dealerId })),
      // never in the way of signing in: this only hides screens, and the database refuses them itself
      run(supabase.from("dealers").select("workshop_parts").eq("id", profile.dealerId).maybeSingle()).catch(() => null),
    ]);
    return { profile, dealer: dealer && { ...dealer, workshopParts: modules?.workshopParts ?? true }, subscription };
  },
};
