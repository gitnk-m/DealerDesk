// Dates travel as "YYYY-MM-DD" strings between the app and the data layer, and show as DD/MM/YYYY.
import { format, parseISO, isValid, addYears } from "date-fns";

/** Date -> "YYYY-MM-DD" (local calendar day), or null. */
export const toISODate = (date) => (date && isValid(date) ? format(date, "yyyy-MM-dd") : null);

/** "YYYY-MM-DD" -> Date, or null. */
export const fromISODate = (text) => {
  if (!text) return null;
  const d = parseISO(text);
  return isValid(d) ? d : null;
};

/** "YYYY-MM-DD" or Date -> "DD/MM/YYYY", or an empty string. */
export const formatDate = (value) => {
  const d = typeof value === "string" ? fromISODate(value) : value;
  return d && isValid(d) ? format(d, "dd/MM/yyyy") : "";
};

/** Same day next year, used for renewals. */
export const plusOneYear = (date) => (date ? addYears(date, 1) : null);
