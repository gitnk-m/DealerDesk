// Plain business constants. No React, no Supabase: reusable on a future server.

export const ROLES = Object.freeze({ MASTER: "master", ADMIN: "admin", SALE: "sale", SERVICE: "service", BACKOFFICE: "backoffice" });

export const ROLE_LABELS = Object.freeze({
  master: "DealerDesk Master",
  admin: "Admin",
  sale: "Sale",
  service: "Service",
  backoffice: "Backoffice",
  executive: "Executive", // version 1 only: shown on old records
});

/** The four logins of a dealership: one active login per role. */
export const DEALER_ROLES = Object.freeze(["admin", "sale", "service", "backoffice"]);
export const ROLE_ORDER = Object.freeze([...DEALER_ROLES, "executive"]);

/** Days the app stays read-only after a subscription ends, before it is locked. */
export const SUBSCRIPTION_GRACE_DAYS = 7;

/** A subscription shows as "expiring" this many days before its end date. */
export const SUBSCRIPTION_WARNING_DAYS = 30;
