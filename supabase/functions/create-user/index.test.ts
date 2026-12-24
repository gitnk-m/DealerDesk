// Tests for the create-user rules. Run: scripts/functions-test.sh
import { assertEquals, assert } from "jsr:@std/assert@1";
import { startMock, loadFunction, type MockState } from "../_test/mock_supabase.ts";

const A = "20000000-0000-0000-0000-00000000000a", B = "20000000-0000-0000-0000-00000000000b", C = "20000000-0000-0000-0000-00000000000c";
const id = (n: string) => `30000000-0000-0000-0000-0000000000${n}`;
const state: MockState = {
  tokens: { master: "10000000-0000-0000-0000-000000000001", adminA: id("a1"), saleA: id("a2"), adminB: id("b1") },
  profiles: [
    { id: "10000000-0000-0000-0000-000000000001", role: "master", dealer_id: null, active: true, deleted_at: null },
    { id: id("a1"), role: "admin", dealer_id: A, active: true, deleted_at: null, email: "admin@a.test" },
    { id: id("a2"), role: "sale", dealer_id: A, active: true, deleted_at: null, email: "sale@a.test" },
    { id: id("b1"), role: "admin", dealer_id: B, active: true, deleted_at: null },
  ],
  dealers: [
    { id: A, deleted_at: null },
    { id: B, deleted_at: null },
    { id: C, deleted_at: null },
  ],
  rpc: { dealer_access: () => ({ body: "full" }) },
  calls: [],
};
const mock = startMock(state);
const call = await loadFunction("../create-user/index.ts", mock.url);
const opts = { sanitizeOps: false, sanitizeResources: false };
const person = (email: string) => ({ role: "backoffice", fullName: "Kavya S", email, password: "welcome123", mobile: "98431 22075" });

Deno.test("an admin adds a Service login to their own dealer", opts, async () => {
  const r = await call({ ...person("kavya@a.test"), role: "service", dealerId: B }, { token: "adminA" });
  assertEquals(r.status, 201);
  assertEquals(r.body.role, "service");
  assertEquals(r.body.dealerId, A);
});

Deno.test("refusals", opts, async () => {
  assertEquals((await call(person("x1@a.test"), { token: "" })).status, 401);
  assertEquals((await call(person("x2@a.test"), { token: "saleA" })).status, 403);
  assertEquals((await call(person("admin@a.test"), { token: "adminA" })).status, 409, "email taken");
  const second = await call({ ...person("x3@a.test"), role: "sale" }, { token: "adminA" });
  assertEquals(second.status, 409, "one Sale login already");
  assertEquals(second.body.error, "This dealership already has an active Sale login. Disable it first.");
  for (const role of ["admin", "master", "executive", "", "toString"]) {
    assertEquals((await call({ ...person("x8@a.test"), role }, { token: "adminA" })).status, 400, `an admin can't add "${role}"`);
  }
  assertEquals((await call({ ...person("x9@b.test"), dealerId: B }, { token: "master" })).status, 409, "one Admin login already");
  assertEquals((await call({ ...person("x4@a.test"), password: "short" }, { token: "adminA" })).status, 400);
  assertEquals((await call({ ...person("x5@a.test"), mobile: "12345" }, { token: "adminA" })).status, 400);
});

Deno.test("Master adds an admin to a dealer", opts, async () => {
  const r = await call({ ...person("newadmin@c.test"), dealerId: C }, { token: "master" });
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

Deno.test("a second login caught by the database gets the same message", opts, async () => {
  state.failProfileInsert = 'duplicate key value violates unique constraint "profiles_one_active_per_role_uq"';
  const r = await call(person("x7@a.test"), { token: "adminA" });
  state.failProfileInsert = undefined;
  assertEquals(r.status, 409);
  assertEquals(r.body.error, "This dealership already has an active Backoffice login. Disable it first.");
});
