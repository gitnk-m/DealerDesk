import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/** ₹ with Indian (lakh/crore) grouping: 1240000 → "₹ 12,40,000" */
export function formatINR(amount) {
  return "₹ " + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(amount);
}

/** Indian mobile number for display: "9843122075" → "+91 98431 22075". Empty stays empty. */
export function formatMobile(mobile) {
  if (!mobile) return "";
  const d = String(mobile).replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : `+91 ${d}`;
}
