// Spare parts (docs/V2_PLAN.md, sections 2.1, 2.2 and 2.5). No React, no Supabase.
// The database checks everything again (20261225000100_parts_stock.sql).

export const CATEGORIES = Object.freeze({
  engine: "Engine", brakes: "Brakes", electricals: "Electricals", body: "Body",
  oils: "Oils and lubricants", accessories: "Accessories", other: "Other",
});
export const UNITS = Object.freeze({ piece: "Piece", set: "Set", litre: "Litre" });

/** Why the stock moved. */
export const MOVEMENTS = Object.freeze({
  opening: "Stock when added",
  received: "Received",
  receipt_cancelled: "Receipt cancelled",
  count: "Count corrected",
  damaged: "Damaged",
  lost: "Lost",
  vendor_return: "Returned to vendor",
  sold: "Sold",
  sale_return: "Returned by customer",
  job_used: "Used in the workshop",
  job_back: "Taken off a job card",
});
export const ADJUST_KINDS = Object.freeze(["count", "damaged", "lost", "vendor_return"]);

/** 4, "piece" → "4 pieces" */
export const formatQty = (qty, unit) => `${Number(qty).toLocaleString("en-IN")} ${unit}${Number(qty) === 1 ? "" : "s"}`;

/** "out" | "low" | "ok". Low: at or below the reorder level, when there is one. */
export const stockState = (p) => (p.stock <= 0 ? "out" : p.reorderLevel != null && p.stock <= p.reorderLevel ? "low" : "ok");
/** Needs ordering: at or below its reorder level. A part without a level never does. */
export const needsReorder = (p) => !p.hidden && p.reorderLevel != null && p.stock <= p.reorderLevel;

/** Typed quantity → number, or null when it isn't one this unit allows. */
export function parseQty(text, unit) {
  const t = String(text).trim();
  if (!(unit === "litre" ? /^\d{1,6}(\.\d{1,2})?$/ : /^\d{1,6}$/).test(t)) return null;
  return Number(t);
}
export const qtyHelp = (unit) => (unit === "litre" ? "Enter litres, like 2 or 0.8." : "Enter a whole number.");

/** Typed selling price → whole rupees, or null when it isn't one. */
export const parsePrice = (text) => (/^\d{1,7}$/.test(text) && Number(text) > 0 ? Number(text) : null);

/** Parts matching every word typed, in the number or name. Those that start with it come first. */
export function searchParts(parts, text) {
  const typed = text.trim().toLowerCase();
  if (!typed) return [];
  const words = typed.split(/\s+/);
  // "mirror r" must offer "Mirror, right" before "Mirror, left", which only has an r inside a word
  const startsWords = (p) => {
    const own = `${p.partNo} ${p.name}`.toLowerCase().split(/[^a-z0-9.]+/);
    return words.every((w) => own.some((o) => o.startsWith(w)));
  };
  const rank = (p) => (p.partNo.toLowerCase().startsWith(typed) ? 0 : p.name.toLowerCase().startsWith(typed) ? 1 : startsWords(p) ? 2 : 3);
  return parts
    .filter((p) => !p.hidden && words.every((w) => `${p.partNo} ${p.name}`.toLowerCase().includes(w)))
    .sort((a, b) => rank(a) - rank(b));
}

/** { field: message } for the part form. */
export function validatePart(v) {
  const e = {};
  if (!v.partNo.trim()) e.partNo = "Enter the part number.";
  if (v.name.trim().length < 2) e.name = "Enter the part's name.";
  if (!v.category) e.category = "Choose the category.";
  if (!Number(v.price)) e.price = "Enter the selling price.";
  if (v.opening && parseQty(v.opening, v.unit) == null) e.opening = qtyHelp(v.unit);
  if (v.reorderLevel && parseQty(v.reorderLevel, v.unit) == null) e.reorderLevel = qtyHelp(v.unit);
  if (!v.allModels && !v.modelIds.length) e.models = "Choose at least one model, or all models.";
  return e;
}

/** The reorder list as text for WhatsApp, grouped by the vendor who last supplied each part. */
export function reorderText(groups, dealerName) {
  return [
    `Parts to order: ${dealerName}`,
    ...groups.map((g) => [`\n*${g.vendorName}*`, ...g.parts.map((p, i) => `${i + 1}. ${p.partNo} ${p.name} (${formatQty(p.stock, p.unit)} left)`)].join("\n")),
  ].join("\n");
}
