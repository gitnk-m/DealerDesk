// Job cards of the workshop (docs/V2_PLAN.md, section 2.4). Whole rupees. No React, no Supabase.
// The database checks everything again (20261225000600_workshop_links.sql).
import { BILL_METHODS } from "./partBills";
import { formatQty } from "./parts";

export const JOB_TYPES = Object.freeze({ free: "Free service", paid: "Paid service", repair: "Repair", accident: "Accident", warranty: "Warranty" });
export const JOB_STATUSES = Object.freeze({ open: "Open", in_progress: "In progress", ready: "Ready", delivered: "Delivered", cancelled: "Cancelled" });
export const FIND_MIN = 4; // letters or digits before a bike is searched

export const cardNo = (card) => `JC-${card.number}`;
/** The registration number, or the chassis number until the bike is registered. */
export const bikeNo = (card) => card.registrationNo ?? card.chassisNo;

/** Parts and work can only change before the bike is ready. */
export const canWork = (card) => card.status === "open" || card.status === "in_progress";
/** Past its promised time and not ready yet. */
export const isLate = (card, now = new Date()) => canWork(card) && new Date(card.promisedAt) < now;

export const partsTotal = (card) => card.parts.reduce((t, l) => t + l.amount, 0);

/** "tn 25-ab 1234" → "TN25AB1234" */
export const plate = (text) => String(text ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** { field: message } for a new outside bike. */
export function validateBike(b) {
  const e = {};
  if (!/^.{6,12}$/.test(plate(b.registrationNo))) e.registrationNo = "Enter 6 to 12 letters and digits.";
  if (!/^.{6,20}$/.test(plate(b.chassisNo))) e.chassisNo = "Enter 6 to 20 letters and digits.";
  if (!/^.{5,20}$/.test(plate(b.engineNo))) e.engineNo = "Enter 5 to 20 letters and digits.";
  if (b.modelName.trim().length < 2) e.modelName = "Enter the make and model.";
  if (b.colour.trim().length < 2) e.colour = "Enter the colour.";
  return e;
}

/** One complaint per line, without empty lines. */
export const toLines = (text) => text.split("\n").map((x) => x.trim()).filter(Boolean);

/** { field: message } for what is typed at check-in. `promisedAt` is a Date or null. */
export function validateJob({ km, type, complaints, promisedAt }) {
  const e = {};
  if (!/^\d{1,7}$/.test(km) || Number(km) > 1000000) e.km = "Enter the kilometre reading.";
  if (!JOB_TYPES[type]) e.type = "Choose the type of job.";
  const lines = toLines(complaints);
  if (lines.length > 20 || lines.some((l) => l.length > 200)) e.complaints = "Keep to 20 lines of 200 letters each.";
  if (!promisedAt) e.promised = "Choose the date and time.";
  return e;
}

/**
 * The scheduled service filled in by itself: for a Free or Paid service, the oldest one that is due or overdue,
 * of the same type if there is one. Null: none.
 */
export function suggestService(type, services) {
  if (type !== "free" && type !== "paid") return null;
  const due = services.filter((s) => s.status === "due" || s.status === "overdue");
  return (due.find((s) => s.serviceType === type) ?? due[0])?.id ?? null;
}
/** The bike's next service after a delivery, of its open services in order of due date. */
export const nextService = (card, services) => services.find((s) => s.id !== card.serviceId && s.dueOn >= card.deliveredOn);
/** "2nd free service, due 14/01/2027 or 5,000 km" */
export const serviceDue = (s, date) => `${s.name}, due ${date(s.dueOn)}${s.dueAfterKm ? ` or ${s.dueAfterKm.toLocaleString("en-IN")} km` : ""}`;

/** Money taken, per method: [{ method, label, amount }]. */
export const jobTakings = (cards) =>
  Object.entries(BILL_METHODS).map(([method, label]) => ({ method, label, amount: cards.filter((c) => c.method === method).reduce((t, c) => t + c.total, 0) }));

/** The bill as text for WhatsApp. `next`: the bike's next service, if there is one. */
export function jobBillText(c, dealerName, { money, date, next }) {
  return [
    `*${dealerName}*`,
    `Bill ${c.billNo}, ${date(c.deliveredOn)}`,
    `Customer: ${c.customerName}`,
    `Bike: ${bikeNo(c)}, ${c.modelName}, ${c.kmReading.toLocaleString("en-IN")} km`,
    `${JOB_TYPES[c.jobType]}, job card ${cardNo(c)}`,
    ...(c.work.length ? ["", "Work done:", ...c.work.map((w) => `- ${w.text}`)] : []),
    ...(c.parts.length ? ["", "Parts:", ...c.parts.map((l, i) => `${i + 1}. ${l.name} (${l.partNo})\n${formatQty(l.quantity, l.unit)} x ${money(l.price)} = ${money(l.amount)}${l.underWarranty ? " (under warranty)" : ""}`)] : []),
    "",
    `Parts: ${money(c.partsTotal)}`,
    `Labour: ${money(c.labour)}`,
    `*Total: ${money(c.total)}*`,
    c.method ? `Paid by ${BILL_METHODS[c.method]}` : "Nothing to pay",
    ...(c.notes ? ["", `Please note: ${c.notes}`] : []),
    ...(next ? ["", `Next service: ${serviceDue(next, date)}`] : []),
  ].join("\n");
}
