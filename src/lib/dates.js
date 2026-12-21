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

/** Typed "DD/MM/YYYY" -> Date, or null when it isn't a real date. */
export const parseDMY = (text) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(text ?? "").trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
};
