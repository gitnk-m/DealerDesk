// Tests for the reset-password rules. Run: scripts/functions-test.sh
import { assertEquals, assert } from "jsr:@std/assert@1";
import { startMock, loadFunction, type MockState } from "../_test/mock_supabase.ts";

const A = "20000000-0000-0000-0000-00000000000a", B = "20000000-0000-0000-0000-00000000000b";
const id = (n: string) => `30000000-0000-0000-0000-0000000000${n}`;
const state: MockState = {
  tokens: { master: "10000000-0000-0000-0000-000000000001", adminA: id("a1"), execA: id("a2"), adminB: id("b1"), disabled: id("a9") },
  profiles: [
    { id: "10000000-0000-0000-0000-000000000001", role: "master", dealer_id: null, full_name: "Master", active: true, deleted_at: null },
    { id: id("a1"), role: "admin", dealer_id: A, full_name: "Admin A", active: true, deleted_at: null },
    { id: id("a2"), role: "executive", dealer_id: A, full_name: "Exec One", active: true, deleted_at: null },
    { id: id("a9"), role: "admin", dealer_id: A, full_name: "Old Admin", active: false, deleted_at: null },
    { id: id("b1"), role: "admin", dealer_id: B, full_name: "Admin B", active: true, deleted_at: null },
    { id: id("b2"), role: "executive", dealer_id: B, full_name: "Exec B", active: true, deleted_at: null },
  ],
  dealers: [],
  rpc: {
    dealer_access: (a) => ({ body: a.p_dealer_id === B ? "read_only" : "full" }),
    end_user_sessions: () => ({ body: 2 }),
    log_activity: () => ({ body: null }),
  },
  calls: [],
};
const mock = startMock(state);
const call = await loadFunction("../reset-password/index.ts", mock.url);
const opts = { sanitizeOps: false, sanitizeResources: false };
const pw = "newpass123";

Deno.test("an admin resets their own executive: signed out everywhere and logged", opts, async () => {
  state.calls = [];
  const r = await call({ userId: id("a2"), password: pw }, { token: "adminA" });
  assertEquals(r.status, 200);
  assert(state.calls.some((c) => c.path === `/auth/v1/admin/users/${id("a2")}` && c.method === "PUT"), "password changed");
  const end = state.calls.find((c) => c.path === "/rest/v1/rpc/end_user_sessions");
  assertEquals((end?.body as Record<string, unknown>)?.p_user_id, id("a2"));
  const log = state.calls.find((c) => c.path === "/rest/v1/rpc/log_activity")?.body as Record<string, unknown>;
  assertEquals(log.p_summary, "Password reset for Exec One");
  assert(!JSON.stringify(log).includes(pw), "the password is never logged");
});

Deno.test("refusals", opts, async () => {
  const cases: [string, string, number][] = [
    ["", id("a2"), 401], // not signed in
    ["disabled", id("a2"), 403], // disabled login
    ["execA", id("a2"), 403], // executives can't reset
    ["adminA", id("a1"), 403], // not yourself
    ["adminA", id("b2"), 403], // another dealer's executive
    ["adminA", "10000000-0000-0000-0000-000000000001", 403], // Master
    ["adminB", id("b2"), 403], // subscription in grace: changes paused
    ["master", id("a2"), 403], // Master resets admins only
  ];
  for (const [token, userId, status] of cases) {
    const r = await call({ userId, password: pw }, { token });
    assertEquals(r.status, status, `${token || "signed out"} → ${userId}`);
  }
  assertEquals((await call({ userId: id("a2"), password: "short" }, { token: "adminA" })).status, 400);
});

Deno.test("Master resets a dealer's admin", opts, async () => {
  assertEquals((await call({ userId: id("b1"), password: pw }, { token: "master" })).status, 200);
});

Deno.test("only the DealerDesk app's address is allowed by the browser", opts, async () => {
  const ok = await call(null, { origin: "http://localhost:5173", method: "OPTIONS" });
  assertEquals(ok.headers.get("Access-Control-Allow-Origin"), "http://localhost:5173");
  const other = await call(null, { origin: "https://evil.example", method: "OPTIONS" });
  assertEquals(other.headers.get("Access-Control-Allow-Origin"), "https://dealerdesk-trulle.netlify.app");
});
