// What a subscription status means for the app. Mirrors public.dealer_access() in the database,
// which is what actually enforces it.

/** "full" (can work), "read_only" (grace period) or "blocked" (suspended). */
export function accessFor(subscriptionStatus) {
  if (subscriptionStatus === "grace") return "read_only";
  if (subscriptionStatus === "suspended") return "blocked";
  return "full";
}
