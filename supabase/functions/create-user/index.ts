// DealerDesk · create-user Edge Function
//
// The only way to add a login:
//   * Master adds a dealer's Admin: { dealerId, fullName, email, password, mobile? }
//   * An Admin adds their own dealer's Sale, Service or Backoffice login:
//     { role, fullName, email, password, mobile? }
//
// It runs with the service role (needed to create logins), so it checks the caller's
// role itself. A dealer has one active login per role. The database enforces that again,
// so it holds even if two people add a login at the same moment.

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


const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MOBILE = /^[6-9][0-9]{9}$/;
const STAFF: Record<string, string> = { sale: "Sale", service: "Service", backoffice: "Backoffice" };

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

  // What do they want to create?
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail(400, "The request could not be read.");
  }
  const fullName = String(body.fullName ?? "").trim().replace(/\s+/g, " ");
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const mobile = body.mobile ? String(body.mobile).replace(/\D/g, "").slice(-10) : null;

  let role: string;
  let dealerId: string;
  if (caller.role === "master") {
    role = "admin";
    dealerId = String(body.dealerId ?? "");
    if (!dealerId) return fail(400, "Choose the dealer for this admin.");
  } else if (caller.role === "admin") {
    role = String(body.role ?? "");
    if (!Object.hasOwn(STAFF, role)) return fail(400, "Choose the login to add: Sale, Service or Backoffice.");
    dealerId = caller.dealer_id;
  } else {
    return fail(403, "Only an admin can add logins.");
  }

  if (fullName.length < 2) return fail(400, "Enter the person's full name.");
  if (!EMAIL.test(email)) return fail(400, "Enter a valid email address.");
  if (password.length < 8) return fail(400, "The password must be at least 8 characters.");
  if (mobile && !MOBILE.test(mobile)) return fail(400, "Mobile number must be 10 digits and start with 6, 7, 8 or 9.");

  // The dealer must exist and (for admins) have a working subscription.
  const { data: dealer } = await admin
    .from("dealers")
    .select("id, deleted_at")
    .eq("id", dealerId)
    .maybeSingle();
  if (!dealer || dealer.deleted_at) return fail(404, "Dealer not found.");
  if (caller.role === "admin") {
    const { data: access } = await admin.rpc("dealer_access", { p_dealer_id: dealerId });
    if (access !== "full") return fail(403, "Your dealership's subscription has ended, so changes are paused.");
  }

  // Friendly early check; the database is the real guard.
  const taken = `This dealership already has an active ${STAFF[role] ?? "Admin"} login. Disable it first.`;
  const { count } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("dealer_id", dealerId)
    .eq("role", role)
    .eq("active", true)
    .is("deleted_at", null);
  if ((count ?? 0) > 0) return fail(409, taken);

  // Create the login, then its profile. If the profile fails, remove the login again.
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createError || !created?.user) {
    const emailUsed = /already|registered|exists/i.test(createError?.message ?? "");
    return fail(emailUsed ? 409 : 400, emailUsed ? "A login with this email already exists." : "The login could not be created.");
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: created.user.id,
    dealer_id: dealerId,
    role,
    full_name: fullName,
    email,
    mobile,
    created_by: caller.id,
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    // The details stay in the function's logs; the browser gets a plain message.
    console.error("create-user: profile insert failed", profileError);
    const second = /already has an active|profiles_one_active_per_role_uq/i.test(profileError.message ?? "");
    return fail(second ? 409 : 400, second ? taken : "The login could not be set up. Please try again.");
  }

  return reply(201, { id: created.user.id, email, role, dealerId });
});
