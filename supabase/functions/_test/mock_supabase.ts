// A small stand-in for the parts of Supabase the Edge Functions call (auth and REST), so their
// rules can be tested without a real project. Test-only: never deployed.
//
// State: logins by access token, profile and dealer rows, and RPC answers. Every request is
// recorded in `calls` so a test can check what the function did.

export type Row = Record<string, unknown>;
export type MockState = {
  tokens: Record<string, string>; // access token -> user id
  profiles: Row[];
  dealers: Row[];
  rpc: Record<string, (args: Row) => { status?: number; body: unknown }>;
  failProfileInsert?: string; // make the profile insert fail with this message
  calls: { method: string; path: string; body?: unknown }[];
};

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

/** PostgREST-style filters from the query string, e.g. id=eq.X, deleted_at=is.null. */
function matches(row: Row, params: URLSearchParams) {
  for (const [key, value] of params) {
    if (["select", "limit", "order"].includes(key)) continue;
    const [op, ...rest] = value.split(".");
    const want = rest.join(".");
    const have = row[key];
    if (op === "eq" && String(have) !== want) return false;
    if (op === "is" && want === "null" && have != null) return false;
  }
  return true;
}

export function startMock(state: MockState) {
  const server = Deno.serve({ port: 0, onListen() {} }, async (req) => {
    const url = new URL(req.url);
    const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.json().catch(() => undefined);
    state.calls.push({ method: req.method, path: url.pathname, body });
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");

    if (url.pathname === "/auth/v1/user") {
      const id = state.tokens[token];
      return id ? json({ id, aud: "authenticated" }) : json({ message: "invalid JWT" }, 401);
    }
    if (url.pathname.startsWith("/auth/v1/admin/users/") && req.method === "PUT") {
      return json({ id: url.pathname.split("/").pop() });
    }
    if (url.pathname === "/auth/v1/admin/users" && req.method === "POST") {
      const b = body as Row;
      if (state.profiles.some((p) => p.email === b.email)) return json({ msg: "A user with this email address has already been registered" }, 422);
      return json({ id: crypto.randomUUID(), email: b.email });
    }
    if (url.pathname.startsWith("/auth/v1/admin/users/") && req.method === "DELETE") return json({});

    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      const fn = url.pathname.slice("/rest/v1/rpc/".length);
      const answer = state.rpc[fn]?.((body ?? {}) as Row) ?? { body: null };
      return json(answer.body, answer.status ?? 200);
    }
    const table = url.pathname.slice("/rest/v1/".length);
    const rows = table === "profiles" ? state.profiles : table === "dealers" ? state.dealers : [];
    if (req.method === "POST") {
      if (table === "profiles" && state.failProfileInsert) {
        return json({ message: state.failProfileInsert, code: "P0001", details: null, hint: null }, 400);
      }
      rows.push(body as Row);
      return json(null, 201);
    }
    const found = rows.filter((r) => matches(r, url.searchParams));
    if (req.method === "HEAD") return new Response(null, { status: 200, headers: { "Content-Range": `0-0/${found.length}` } });
    const single = (req.headers.get("Accept") ?? "").includes("vnd.pgrst.object");
    if (single) return found.length ? json(found[0]) : json({ message: "no rows" }, 406, { "Content-Range": "*/0" });
    return json(found, 200, { "Content-Range": `0-${found.length}/${found.length}` });
  });
  return { url: `http://127.0.0.1:${server.addr.port}`, close: () => server.shutdown() };
}

/** Load an Edge Function against the mock. It listens on its own port; returns a caller. */
export async function loadFunction(path: string, mockUrl: string) {
  Deno.env.set("SUPABASE_URL", mockUrl);
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
  // Deno.serve() in the function listens on port 8000.
  await import(path);
  return async (body: unknown, { token = "", origin = "https://dealerdesk-trulle.netlify.app", method = "POST" } = {}) => {
    const res = await fetch("http://127.0.0.1:8000/", {
      method,
      headers: { Authorization: `Bearer ${token}`, Origin: origin, "Content-Type": "application/json" },
      body: method === "POST" ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text === "ok" ? '"ok"' : text) : null, headers: res.headers };
  };
}
