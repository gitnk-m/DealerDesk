// Counts behind the dashboards of Sale, Service and Backoffice. The Admin's come from the database (admin_dashboard()).
// Plain functions, no React.
// Every input is a list the app already loads (vehicles, enquiries, bookings, sales). Dates are "YYYY-MM-DD"
// (timestamps are cut to their date). Counts only; no amounts.

const IST_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
/** "YYYY-MM-DD" as is; a timestamp becomes its date in India. */
const day = (d) => {
  if (!d) return "";
  const s = String(d);
  return s.length > 10 ? IST_DAY.format(new Date(s)) : s;
};

/** "YYYY-MM" of the month n months before today's month. */
function monthBack(today, n) {
  const [y, m] = today.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - n, 1));
  return d.toISOString().slice(0, 7);
}

/** The periods offered for the Admin's charts, in months (admin_dashboard() in the database). */
export const PERIODS = Object.freeze([
  { value: "1", label: "This month" },
  { value: "3", label: "Last 3 months" },
  { value: "6", label: "Last 6 months" },
]);
const within = (d, from, today) => Boolean(d) && day(d) >= from && day(d) <= today;

/**
 * Bikes in the showroom (In stock and Booked), by brand and, under each brand, by model.
 * Returns [{ brand, inStock, booked, total, models: [{ model, inStock, booked, total }] }], biggest first.
 */
export function stockByBrand(vehicles) {
  const brands = new Map();
  for (const v of vehicles) {
    if (v.status !== "in_stock" && v.status !== "blocked") continue;
    const brand = v.manufacturerName || "Other";
    const b = brands.get(brand) ?? { brand, inStock: 0, booked: 0, total: 0, models: new Map() };
    const m = b.models.get(v.modelName) ?? { model: v.modelName, inStock: 0, booked: 0, total: 0 };
    const key = v.status === "in_stock" ? "inStock" : "booked";
    b[key] += 1; b.total += 1; m[key] += 1; m.total += 1;
    b.models.set(v.modelName, m);
    brands.set(brand, b);
  }
  const byTotal = (a, b) => b.total - a.total;
  return [...brands.values()]
    .map((b) => ({ ...b, models: [...b.models.values()].sort((x, y) => byTotal(x, y) || x.model.localeCompare(y.model)) }))
    .sort((a, b) => byTotal(a, b) || a.brand.localeCompare(b.brand));
}

/** Share of a total as a whole percent ("0%" when the total is 0). */
export const percent = (value, total) => `${total ? Math.round((value / total) * 100) : 0}%`;

/**
 * This month so far, next to the same days of last month (1st to today's day, cut to last month's length),
 * so a comparison partway through the month is fair. Bikes returned by the customer are not counted as retailed.
 * Returns { current, previous, previousMonth: "YYYY-MM", previousTo: "YYYY-MM-DD" }; each has enquiries,
 * bookings, retailed and servicesDone.
 */
export function monthToDate({ enquiries, bookings, sales, services }, today) {
  const from = `${today.slice(0, 7)}-01`;
  const previousMonth = monthBack(today, 1);
  const [y, m] = previousMonth.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const previousTo = `${previousMonth}-${String(Math.min(Number(today.slice(8, 10)), lastDay)).padStart(2, "0")}`;
  const counts = (a, b) => ({
    enquiries: enquiries.filter((e) => within(e.createdAt, a, b)).length,
    bookings: bookings.filter((x) => within(x.bookedOn, a, b)).length,
    retailed: sales.filter((s) => s.status !== "returned" && within(s.retailDate, a, b)).length,
    servicesDone: services.filter((s) => s.outcome === "done" && within(s.doneOn, a, b)).length,
  });
  return { current: counts(from, today), previous: counts(`${previousMonth}-01`, previousTo), previousMonth, previousTo };
}
