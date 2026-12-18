// One error type for the whole app. `message` is always fit to show the user.

export class DataError extends Error {
  /** @param {string} message  @param {{ code?: string, cause?: unknown }} [opts] */
  constructor(message, { code, cause } = {}) {
    super(message);
    this.name = "DataError";
    this.code = code;
    this.cause = cause;
  }
}

const GENERIC = "Something went wrong. Please try again.";

// Known messages from the backend that need friendlier words.
const REWRITES = [
  [/invalid login credentials/i, "The email or password is wrong."],
  [/email not confirmed/i, "This login hasn't been confirmed yet. Ask your admin."],
  [/failed to fetch|network ?error|load failed/i, "Can't reach DealerDesk. Check your internet connection."],
  [/jwt expired|invalid jwt|refresh token/i, "Your session has expired. Please sign in again."],
  [/permission denied|row-level security/i, "You don't have permission to do this."],
  [/duplicate key value/i, "This already exists."],
];

/** Turn anything thrown by a provider into a DataError. */
export function toDataError(error) {
  if (error instanceof DataError) return error;
  const raw = error?.message || error?.error_description || String(error ?? "");
  const code = error?.code;
  for (const [pattern, message] of REWRITES) {
    if (pattern.test(raw)) return new DataError(message, { code, cause: error });
  }
  // Our own database actions raise plain sentences (errcode P0001, 23514, 42501…): show them as they are.
  if (raw && /^[A-Z][^\n]{3,200}[.!?]$/.test(raw.trim())) return new DataError(raw.trim(), { code, cause: error });
  return new DataError(GENERIC, { code, cause: error });
}
