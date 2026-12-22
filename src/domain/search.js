// Dashboard search: find a customer by mobile number, or a bike by registration or chassis number.
// Plain functions over lists the app already loads, so each person finds only what they may see.
// Letters, digits only: spaces, dashes and case are ignored. A part of a number matches anywhere in it.

export const SEARCH_MIN = 6;
const LIMIT = 10;

/** "tn 25-ab 1234" → "TN25AB1234". */
export const normalise = (text) => String(text ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** A typed mobile without +91 or a leading 0: "+91 98431 22075" → "9843122075"; parts stay as typed. */
const mobilePart = (q) => (/^91\d{10}$/.test(q) ? q.slice(2) : /^0\d{10}$/.test(q) ? q.slice(1) : q);

/**
 * Search customers, bikes and sales.
 * Returns { tooShort, customers: [{ customer, field, sales }], bikes: [{ vehicle, sale, field }] }.
 * field: "mobile" | "second mobile" | "chassis" | "registration". Sales returned by the customer are
 * kept (marked by their status); a bike's sale is its active one, else its latest.
 */
export function search(query, { customers = [], vehicles = [], sales = [] }) {
  const q = normalise(query);
  if (q.length < SEARCH_MIN) return { tooShort: true, customers: [], bikes: [] };

  const salesOf = new Map();
  const saleOfVehicle = new Map();
  for (const s of sales) {
    if (!salesOf.has(s.customerId)) salesOf.set(s.customerId, []);
    salesOf.get(s.customerId).push(s);
    const had = saleOfVehicle.get(s.vehicleId);
    if (!had || (had.status !== "active" && (s.status === "active" || s.retailDate > had.retailDate))) saleOfVehicle.set(s.vehicleId, s);
  }

  const foundCustomers = [];
  if (/^\d+$/.test(q)) {
    const digits = mobilePart(q);
    for (const c of customers) {
      const field = c.mobile?.includes(digits) ? "mobile" : c.altMobile?.includes(digits) ? "second mobile" : null;
      if (field) foundCustomers.push({ customer: c, field, sales: salesOf.get(c.id) ?? [] });
    }
  }

  const bikes = new Map();
  for (const v of vehicles) {
    if (normalise(v.chassisNo).includes(q)) bikes.set(v.id, { vehicle: v, sale: saleOfVehicle.get(v.id) ?? null, field: "chassis" });
  }
  for (const s of sales) {
    if (s.registrationNo && normalise(s.registrationNo).includes(q) && !bikes.has(s.vehicleId)) {
      const vehicle = vehicles.find((v) => v.id === s.vehicleId) ?? null;
      bikes.set(s.vehicleId, { vehicle, sale: saleOfVehicle.get(s.vehicleId) ?? s, field: "registration" });
    }
  }

  return {
    tooShort: false,
    customers: foundCustomers.sort((a, b) => a.customer.name.localeCompare(b.customer.name)).slice(0, LIMIT),
    bikes: [...bikes.values()].slice(0, LIMIT),
    more: foundCustomers.length > LIMIT || bikes.size > LIMIT,
  };
}
