// Plain business constants. No React, no Supabase: reusable on a future server.

export const ROLES = Object.freeze({ MASTER: "master", ADMIN: "admin", EXECUTIVE: "executive" });

export const ROLE_LABELS = Object.freeze({
  master: "DealerDesk Master",
  admin: "Admin",
  executive: "Executive",
});

/** Default number of active executives a dealer may have (set per dealer by Master). */
export const DEFAULT_EXECUTIVE_LIMIT = 5;

/** Days the app stays read-only after a subscription ends, before it is locked. */
export const SUBSCRIPTION_GRACE_DAYS = 7;

/** A subscription shows as "expiring" this many days before its end date. */
export const SUBSCRIPTION_WARNING_DAYS = 30;
