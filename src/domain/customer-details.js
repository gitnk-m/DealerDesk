// Customer and nominee details taken at retail. Plain rules, no React or Supabase.
// The database checks the same rules (migration 20261220000300_retail_details.sql).

export const GUARDIAN_RELATIONS = Object.freeze(["S/O", "D/O", "W/O", "C/O"]);
export const GUARDIAN_LABELS = Object.freeze({ "S/O": "S/O (son of)", "D/O": "D/O (daughter of)", "W/O": "W/O (wife of)", "C/O": "C/O (care of)" });
export const NOMINEE_RELATIONS = Object.freeze(["Spouse", "Father", "Mother", "Son", "Daughter", "Brother", "Sister", "Other"]);

export const PINCODE = /^[1-9][0-9]{5}$/;
export const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const RTO_CODE = /^[A-Z]{2}[0-9]{1,2}$/;
export const MOBILE = /^[6-9][0-9]{9}$/;

// Verhoeff check digit tables (used by Aadhaar).
const D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

/** Digits only: "2345 6789 0123" → "234567890123". */
export const aadhaarDigits = (text) => String(text ?? "").replace(/\D/g, "").slice(0, 12);

/** Shown in groups of four: "2345 6789 0123". */
export const formatAadhaar = (digits) => aadhaarDigits(digits).replace(/(\d{4})(?=\d)/g, "$1 ");

/** 12 digits, not starting with 0 or 1, with a correct check digit. */
export function isAadhaar(text) {
  const s = aadhaarDigits(text);
  if (!/^[2-9][0-9]{11}$/.test(s) || s.length !== String(text).replace(/\s/g, "").length) return false;
  let c = 0;
  for (let i = 0; i < 12; i++) c = D[c][P[i % 8][Number(s[11 - i])]];
  return c === 0;
}

/** RTO office code as stored: capitals, no spaces or hyphens. "tn 25" → "TN25". */
export const cleanRto = (text) => String(text ?? "").toUpperCase().replace(/[\s-]/g, "");

/** Whole years between dob and today. */
export function ageOn(dob, today = new Date()) {
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age -= 1;
  return age;
}

const EARLIEST = new Date(1900, 0, 1);

/**
 * Check the details. values: { address, pincode, guardianRelation, guardianName, dob: Date|null, aadhaar, pan, altMobile,
 * nomineeName, nomineeRelation, nomineeDob: Date|null, rtoCode }, mobile: the customer's main number.
 * required: true at retail (everything but PAN and the secondary mobile); false in Edit customer (all optional,
 * but what is filled in must be valid). nominee: false to skip the nominee and RTO fields.
 * Returns { field: message }.
 */
export function checkDetails(values, { mobile, required = true, nominee = true, today = new Date() } = {}) {
  const e = {};
  const v = values;
  const need = (field, filled, message) => {
    if (required && !filled) e[field] = message;
  };

  need("address", v.address?.trim(), "Enter the customer's address.");
  if (v.pincode) { if (!PINCODE.test(v.pincode)) e.pincode = "Enter the 6-digit pincode."; }
  else need("pincode", false, "Enter the 6-digit pincode.");

  if (required || v.guardianRelation || v.guardianName?.trim()) {
    if (!v.guardianRelation) e.guardianRelation = "Choose S/O, D/O, W/O or C/O.";
    if ((v.guardianName?.trim() ?? "").length < 2) e.guardianName = "Enter the father's, husband's or guardian's name.";
  }

  if (v.dob) {
    if (v.dob < EARLIEST || v.dob > today) e.dob = "Check the date of birth.";
    else if (ageOn(v.dob, today) < 18) e.dob = "The customer must be at least 18 years old.";
  } else need("dob", false, "Enter the customer's date of birth.");

  if (v.aadhaar) { if (!isAadhaar(v.aadhaar)) e.aadhaar = "This Aadhaar number isn't valid. Check the 12 digits."; }
  else need("aadhaar", false, "Enter the 12-digit Aadhaar number.");

  if (v.pan && !PAN.test(v.pan.trim().toUpperCase())) e.pan = "Enter a valid PAN, like ABCDE1234F, or leave it empty.";

  if (v.altMobile) {
    if (!MOBILE.test(v.altMobile)) e.altMobile = "Enter a 10-digit mobile number, or leave it empty.";
    else if (v.altMobile === mobile) e.altMobile = "Use a different number from the main mobile.";
  }

  if (nominee) {
    if ((v.nomineeName?.trim() ?? "").length < 2) e.nomineeName = "Enter the nominee's name.";
    if (!v.nomineeRelation) e.nomineeRelation = "Choose the nominee's relation to the customer.";
    if (!v.nomineeDob) e.nomineeDob = "Enter the nominee's date of birth.";
    else if (v.nomineeDob < EARLIEST || v.nomineeDob > today) e.nomineeDob = "Check the nominee's date of birth.";
    if (!RTO_CODE.test(cleanRto(v.rtoCode))) e.rtoCode = "Enter the RTO office code, like TN25.";
  }
  return e;
}

/** True when a sale was recorded before details were taken, or they were never added. */
export const detailsMissing = (sale) => !sale.nomineeName;
