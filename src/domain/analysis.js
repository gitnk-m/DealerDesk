// Counts behind the dashboard: stock in the showroom and the admin's charts. Plain functions, no React.
// Every input is a list the app already loads (vehicles, enquiries, bookings, sales). Dates are "YYYY-MM-DD"
// (timestamps are cut to their date). Counts only; no amounts.

const IST_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
/** "YYYY-MM-DD" as is; a timestamp becomes its date in India. */
const day = (d) => {
  if (!d) return "";
  const s = String(d);
  return s.length > 10 ? IST_DAY.format(new Date(s)) : s;
};
const MS_DAY = 86400000;
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / MS_DAY);

/** "YYYY-MM" of the month n months before today's month. */
function monthBack(today, n) {
  const [y, m] = today.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - n, 1));
  return d.toISOString().slice(0, 7);
}

/** The periods offered on the dashboard. from: first day included. */
export const PERIODS = Object.freeze([
  { value: "1", label: "This month" },
  { value: "3", label: "Last 3 months" },
  { value: "6", label: "Last 6 months" },
]);
export const periodStart = (today, months) => `${monthBack(today, Number(months) - 1)}-01`;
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

/** Sales (not counting bikes the customer returned) in each of the last 6 months, oldest first. */
export function salesPerMonth(sales, today, months = 6) {
  const keys = Array.from({ length: months }, (_, i) => monthBack(today, months - 1 - i));
  const counts = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const s of sales) {
    const k = day(s.retailDate).slice(0, 7);
    if (s.status !== "returned" && k in counts) counts[k] += 1;
  }
  return keys.map((k) => ({ month: k, value: counts[k] }));
}

/**
 * Enquiries made in the period, and how far they got: booked (now booked, retailed, or booked then cancelled),
 * retailed, lost, still open.
 */
export function enquiryFunnel(enquiries, from, today) {
  const made = enquiries.filter((e) => within(e.createdAt, from, today));
  const n = (statuses) => made.filter((e) => statuses.includes(e.status)).length;
  return {
    enquiries: made.length,
    booked: n(["booked", "retailed", "cancelled"]),
    retailed: n(["retailed"]),
    lost: n(["lost"]),
    open: n(["open"]),
  };
}

/** Enquiries lost in the period, by reason, most first. */
export function lostReasons(enquiries, from, today) {
  const counts = new Map();
  for (const e of enquiries) {
    if (e.status !== "lost" || !within(e.closedAt ?? e.createdAt, from, today)) continue;
    const r = e.lostReason || "Other";
    counts.set(r, (counts.get(r) ?? 0) + 1);
  }
  return [...counts].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

const activeSalesIn = (sales, from, today) => sales.filter((s) => s.status !== "returned" && within(s.retailDate, from, today));

/** Models sold in the period, most first. The first `top` are named; the rest are one "Other models" row. */
export function topModels(sales, from, today, top = 5) {
  const counts = new Map();
  for (const s of activeSalesIn(sales, from, today)) counts.set(s.modelName, (counts.get(s.modelName) ?? 0) + 1);
  const rows = [...counts].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  if (rows.length <= top + 1) return rows;
  const rest = rows.slice(top).reduce((sum, r) => sum + r.value, 0);
  return [...rows.slice(0, top), { label: "Other models", value: rest, other: true }];
}

/** Cash and finance sales in the period, and finance sales by financier (most first). */
export function paymentSplit(sales, from, today) {
  const inPeriod = activeSalesIn(sales, from, today);
  const finance = inPeriod.filter((s) => s.paymentMethod === "finance");
  const byFinancier = new Map();
  for (const s of finance) byFinancier.set(s.financierName || "Not named", (byFinancier.get(s.financierName || "Not named") ?? 0) + 1);
  return {
    cash: inPeriod.length - finance.length,
    finance: finance.length,
    financiers: [...byFinancier].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)),
  };
}

/**
 * Paperwork of the sales made in the period: how many wait for insurance, for registration, or are complete,
 * and for the waiting ones, the longest wait in days since the retail.
 */
export function afterRetail(sales, from, today) {
  const rows = { insurance_pending: { count: 0, oldest: 0 }, registration_pending: { count: 0, oldest: 0 }, complete: { count: 0, oldest: 0 } };
  for (const s of activeSalesIn(sales, from, today)) {
    const r = rows[s.paperworkStatus];
    if (!r) continue;
    r.count += 1;
    if (s.paperworkStatus !== "complete") r.oldest = Math.max(r.oldest, daysBetween(day(s.retailDate), today));
  }
  return rows;
}

/**
 * Each person's enquiries, bookings and sales in the period. conversion: of their enquiries made in the period,
 * the share already retailed (a whole percent), or null with no enquiries.
 */
export function byExecutive(enquiries, bookings, sales, from, today) {
  const people = new Map();
  const row = (name) => {
    if (!people.has(name)) people.set(name, { name, enquiries: 0, retailedEnquiries: 0, bookings: 0, sales: 0 });
    return people.get(name);
  };
  for (const e of enquiries) {
    if (!e.ownerName || !within(e.createdAt, from, today)) continue;
    const r = row(e.ownerName);
    r.enquiries += 1;
    if (e.status === "retailed") r.retailedEnquiries += 1;
  }
  for (const b of bookings) if (b.ownerName && within(b.bookedOn, from, today)) row(b.ownerName).bookings += 1;
  for (const s of activeSalesIn(sales, from, today)) if (s.ownerName) row(s.ownerName).sales += 1;
  return [...people.values()]
    .map(({ retailedEnquiries, ...r }) => ({ ...r, conversion: r.enquiries ? Math.round((retailedEnquiries / r.enquiries) * 100) : null }))
    .sort((a, b) => b.sales - a.sales || b.enquiries - a.enquiries || a.name.localeCompare(b.name));
}

/** Bikes in the showroom by days since they arrived. */
export const STOCK_AGE_BANDS = Object.freeze([
  { label: "0–30 days", max: 30 },
  { label: "31–60 days", max: 60 },
  { label: "61–90 days", max: 90 },
  { label: "Over 90 days", max: Infinity },
]);
export function stockAge(vehicles, today) {
  const counts = STOCK_AGE_BANDS.map((b) => ({ label: b.label, value: 0 }));
  for (const v of vehicles) {
    if ((v.status !== "in_stock" && v.status !== "blocked") || !v.receivedOn) continue;
    const age = daysBetween(day(v.receivedOn), today);
    counts[STOCK_AGE_BANDS.findIndex((b) => age <= b.max)].value += 1;
  }
  return counts;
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
