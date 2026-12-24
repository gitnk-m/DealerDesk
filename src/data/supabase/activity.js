import { supabase } from "./client";
import { run } from "./run";
import { ROLE_LABELS } from "@/domain/constants";

const PAGE = 200;

/** "YYYY-MM-DD" → the start of that day in India, as a timestamp the database compares. */
const dayStart = (iso) => `${iso}T00:00:00+05:30`;
const nextDay = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

export const activity = {
  /**
   * The activity log, newest first, PAGE entries at a time. Admin: their dealership (Master's visits are
   * hidden by the database). Master: every dealer, or one. `before` is the id of the oldest entry already shown.
   */
  async list({ from, to, dealerId = null, before = null }) {
    let q = supabase
      .from("activity_log")
      .select("id, dealer_id, actor_id, actor_role, action, entity_type, entity_id, summary, created_at, dealer:dealers(name)")
      .order("id", { ascending: false })
      .limit(PAGE);
    if (from) q = q.gte("created_at", dayStart(from));
    if (to) q = q.lt("created_at", dayStart(nextDay(to)));
    if (dealerId) q = q.eq("dealer_id", dealerId);
    if (before) q = q.lt("id", before);
    const rows = await run(q);

    // Names of the people who acted. Master's own profile is not visible to a dealer, so it shows as DealerDesk.
    const ids = [...new Set(rows.map((r) => r.actorId).filter(Boolean))];
    const people = ids.length ? await run(supabase.from("profiles").select("id, full_name").in("id", ids)) : [];
    const names = new Map(people.map((p) => [p.id, p.fullName]));

    // Several people may share a login, so the role is shown with the login's name: "Ravi K (Sale)".
    const nameOf = (r) => {
      if (r.actorRole === "master") return "DealerDesk";
      if (!r.actorId) return "System";
      return `${names.get(r.actorId) ?? "Removed user"} (${ROLE_LABELS[r.actorRole] ?? r.actorRole})`;
    };

    const entries = rows.map(({ dealer, ...r }) => ({
      ...r,
      dealerName: dealer?.name ?? "",
      actorName: nameOf(r),
    }));
    return { entries, hasMore: rows.length === PAGE };
  },
};
