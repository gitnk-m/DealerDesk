// The data contract: every function the screens may call, whichever backend serves it.
// Today the only provider is ./supabase. A future ./http provider (our own REST API) or
// ./local provider (offline database) must implement exactly these functions with the
// same inputs, outputs and errors. Screens import `data` from "@/data", never a provider.
//
// Conventions
//   * Objects use camelCase field names (dealerId, ownerId, createdAt). Providers convert.
//   * Dates are "YYYY-MM-DD" strings; timestamps are ISO strings.
//   * Every failure is thrown as a DataError (./errors.js) with a message fit to show the user.

/**
 * @typedef {"master" | "admin" | "executive"} Role
 *
 * @typedef {Object} Profile
 * @property {string} id
 * @property {string|null} dealerId     null for Master
 * @property {Role} role
 * @property {string} fullName
 * @property {string|null} email
 * @property {string|null} mobile
 * @property {boolean} active
 *
 * @typedef {Object} Dealer
 * @property {string} id
 * @property {string} name
 * @property {string|null} city
 * @property {string} subscriptionStart
 * @property {string} subscriptionEnd
 * @property {number} executiveLimit
 * @property {boolean} isTrial
 * @property {boolean} suspended
 *
 * @typedef {"trial"|"active"|"expiring"|"grace"|"suspended"} SubscriptionStatus
 *
 * @typedef {Object} Me
 * @property {Profile|null} profile            null if the login has no DealerDesk profile
 * @property {Dealer|null} dealer              null for Master, or when access is blocked
 * @property {SubscriptionStatus|null} subscription
 *
 * @typedef {Object} Session
 * @property {{ id: string, email: string }} user
 */

/**
 * @typedef {Object} DataProvider
 * @property {boolean} configured                         false if the backend settings are missing
 * @property {Object} auth
 * @property {(creds: {email: string, password: string}) => Promise<Session>} auth.signIn
 * @property {() => Promise<void>} auth.signOut
 * @property {() => Promise<Session|null>} auth.getSession
 * @property {(cb: (session: Session|null) => void) => (() => void)} auth.onAuthChange   returns unsubscribe
 * @property {() => Promise<void>} auth.recordLogin       writes "signed in" to the activity log
 * @property {Object} me
 * @property {(userId: string) => Promise<Me>} me.get
 */

export {};
