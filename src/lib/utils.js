import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/** ₹ with Indian (lakh/crore) grouping: 1240000 → "₹ 12,40,000" */
export function formatINR(amount) {
  return "₹ " + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(amount);
}
