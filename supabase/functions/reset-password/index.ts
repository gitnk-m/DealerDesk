// DealerDesk · reset-password Edge Function
//
// Sets a new temporary password for someone else's login:
//   * An Admin resets the Sale, Service or Backoffice login of their own dealership (only while the subscription allows changes).
//   * Master resets a dealer's Admin.
// Nobody resets their own password here (they use Change password in the app).
// Body: { userId, password }. The password is never stored or logged by DealerDesk; the reset is
// written to the activity log as "Password reset for <name>".
//
// It runs with the service role (needed to change another login's password), so it checks the
// caller's role itself. After a reset, the person is signed out of every device.

import { createClient } from "jsr:@supabase/supabase-js@2";

// Only the DealerDesk app may call this from a browser. Add an address (comma separated) in the
// function's ALLOWED_ORIGINS secret, e.g. when the app moves to its own domain.
const ORIGINS = new Set([
  "https://dealerdesk-trulle.netlify.app",
  "http://localhost:5173",
  "http://localhost:4173",
  ...(Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((o) => o.trim()).filter(Boolean),
]);
const corsFor = (req: Request) => {
  const origin = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.has(origin) ? origin : "https://dealerdesk-trulle.netlify.app",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
};


Deno.serve(async (req) => {
  const cors = corsFor(req);
  const reply = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  const fail = (status: number, error: string) => reply(status, { error });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail(405, "Use POST.");

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Who is calling?
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth?.user) return fail(401, "Please sign in again.");

  const { data: caller } = await admin
    .from("profiles")
    .select("id, role, dealer_id, active, deleted_at")
    .eq("id", auth.user.id)
    .maybeSingle();
  if (!caller || !caller.active || caller.deleted_at) return fail(403, "This login is disabled.");
  if (caller.role !== "admin" && caller.role !== "master") return fail(403, "Only an admin can reset passwords.");

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail(400, "The request could not be read.");
  }
  const userId = String(body.userId ?? "");
  const password = String(body.password ?? "");
  if (password.length < 8) return fail(400, "The password must be at least 8 characters.");
  if (password.length > 72) return fail(400, "The password must be at most 72 characters.");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return fail(400, "Choose whose password to reset.");
  if (userId === caller.id) return fail(403, "Change your own password from your user menu.");

  // Whose password? Unknown and not-allowed look the same, so nothing leaks about other dealers.
  const { data: target } = await admin
    .from("profiles")
    .select("id, role, dealer_id, full_name, deleted_at")
    .eq("id", userId)
    .maybeSingle();
  const allowed =
    target && !target.deleted_at &&
    (caller.role === "master"
      ? target.role === "admin"
      : ["sale", "service", "backoffice"].includes(target.role) && target.dealer_id === caller.dealer_id);
  if (!allowed) return fail(403, "You can't reset this login's password.");

  if (caller.role === "admin") {
    const { data: access } = await admin.rpc("dealer_access", { p_dealer_id: caller.dealer_id });
    if (access !== "full") return fail(403, "Your dealership's subscription has ended, so changes are paused.");
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(target.id, { password });
  if (updateError) {
    const weak = /weak|short|password/i.test(updateError.message ?? "");
    return fail(400, weak ? "This password is too weak. Try a longer one." : "The password could not be changed.");
  }

  // Sign the person out of every device, so a lost phone loses access with the old password.
  const { error: signOutError } = await admin.rpc("end_user_sessions", { p_user_id: target.id });
  if (signOutError) console.error("reset-password: could not end sessions", signOutError);

  await admin.rpc("log_activity", {
    p_dealer_id: target.dealer_id,
    p_action: "password_reset",
    p_entity_type: "profile",
    p_entity_id: target.id,
    p_summary: `Password reset for ${target.full_name}`,
    p_details: {},
    p_actor_id: caller.id,
  });

  return reply(200, { id: target.id });
});
