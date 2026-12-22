// Tests for the create-user rules. Run: scripts/functions-test.sh
import { assertEquals, assert } from "jsr:@std/assert@1";
import { startMock, loadFunction, type MockState } from "../_test/mock_supabase.ts";

const A = "20000000-0000-0000-0000-00000000000a", B = "20000000-0000-0000-0000-00000000000b";
const id = (n: string) => `30000000-0000-0000-0000-0000000000${n}`;
const execs = (n: number, dealer: string) =>
  Array.from({ length: n }, (_, i) => ({ id: crypto.randomUUID(), role: "executive", dealer_id: dealer, active: true, deleted_at: null, email: `e${i}${dealer}@x.test` }));
const state: MockState = {
  tokens: { master: "10000000-0000-0000-0000-000000000001", adminA: id("a1"), execA: id("a2"), adminB: id("b1") },
  profiles: [
    { id: "10000000-0000-0000-0000-000000000001", role: "master", dealer_id: null, active: true, deleted_at: null },
    { id: id("a1"), role: "admin", dealer_id: A, active: true, deleted_at: null, email: "admin@a.test" },
    { id: id("a2"), role: "executive", dealer_id: A, active: true, deleted_at: null, email: "exec@a.test" },
    { id: id("b1"), role: "admin", dealer_id: B, active: true, deleted_at: null },
    ...execs(5, B),
  ],
  dealers: [
    { id: A, executive_limit: 5, deleted_at: null },
    { id: B, executive_limit: 5, deleted_at: null },
  ],
  rpc: { dealer_access: () => ({ body: "full" }) },
  calls: [],
};
const mock = startMock(state);
const call = await loadFunction("../create-user/index.ts", mock.url);
const opts = { sanitizeOps: false, sanitizeResources: false };
const person = (email: string) => ({ fullName: "Kavya S", email, password: "welcome123", mobile: "98431 22075" });

Deno.test("an admin adds an executive to their own dealer", opts, async () => {
  const r = await call(person("kavya@a.test"), { token: "adminA" });
  assertEquals(r.status, 201);
  assertEquals(r.body.role, "executive");
  assertEquals(r.body.dealerId, A);
});

Deno.test("refusals", opts, async () => {
  assertEquals((await call(person("x1@a.test"), { token: "" })).status, 401);
  assertEquals((await call(person("x2@a.test"), { token: "execA" })).status, 403);
  assertEquals((await call(person("admin@a.test"), { token: "adminA" })).status, 409, "email taken");
  assertEquals((await call(person("x3@b.test"), { token: "adminB" })).status, 409, "executive limit reached");
  assertEquals((await call({ ...person("x4@a.test"), password: "short" }, { token: "adminA" })).status, 400);
  assertEquals((await call({ ...person("x5@a.test"), mobile: "12345" }, { token: "adminA" })).status, 400);
});

Deno.test("Master adds an admin to a dealer", opts, async () => {
  const r = await call({ ...person("newadmin@b.test"), dealerId: B }, { token: "master" });
  assertEquals(r.status, 201);
  assertEquals(r.body.role, "admin");
});

Deno.test("a database failure shows a plain message, not database text", opts, async () => {
  state.failProfileInsert = 'new row for relation "profiles" violates check constraint "profiles_mobile_check"';
  const r = await call(person("x6@a.test"), { token: "adminA" });
  state.failProfileInsert = undefined;
  assertEquals(r.status, 400);
  assertEquals(r.body.error, "The login could not be set up. Please try again.");
  assert(state.calls.some((c) => c.method === "DELETE" && c.path.startsWith("/auth/v1/admin/users/")), "the half-made login is removed");
});

Deno.test("the executive limit message from the database is passed on", opts, async () => {
  state.failProfileInsert = "This dealership already has 5 active executives, the most its subscription allows.";
  const r = await call(person("x7@a.test"), { token: "adminA" });
  state.failProfileInsert = undefined;
  assertEquals(r.status, 409);
  assert(r.body.error.startsWith("This dealership already has 5"));
});
