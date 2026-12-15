/**
 * Indian Rupee formatting using the Indian numbering system (lakh / crore grouping).
 * All monetary values in the database are stored in paise (1 ₹ = 100 paise).
 */
export function formatPrice(paise: number): string {
  const n = typeof paise === "number" && Number.isFinite(paise) ? paise : 0;
  return `₹${(n / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPriceShort(paise: number): string {
  const n = typeof paise === "number" && Number.isFinite(paise) ? paise : 0;
  return `₹${Math.round(n / 100).toLocaleString("en-IN")}`;
}

/** Compact Indian notation: ₹1.2L, ₹3.4Cr */
export function formatPriceCompact(paise: number): string {
  const rupees = (typeof paise === "number" && Number.isFinite(paise) ? paise : 0) / 100;
  if (rupees >= 1_00_00_000) return `₹${(rupees / 1_00_00_000).toFixed(2)}Cr`;
  if (rupees >= 1_00_000) return `₹${(rupees / 1_00_000).toFixed(2)}L`;
  return `₹${Math.round(rupees).toLocaleString("en-IN")}`;
}

export const GST_RATE = 0.05;
export const GST_RATE_HIGH = 0.18;

/** Apparel rates under Notification 9/2025–Integrated Tax (Rate). */
export function gstRateForUnitPrice(paise: number): number {
  return paise > 250_000 ? GST_RATE_HIGH : GST_RATE;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export const COLOR_HEX: Record<string, string> = {
  "Washed Black": "#1a1a1a",
  Ecru: "#e8dcc3",
  White: "#ffffff",
  "Washed Grey": "#9a9a9a",
  Sage: "#a8b89a",
  "Baby Pink": "#fce7e7",
  "Baby Blue": "#a8c8e8",
  Black: "#1a1414",
};

export const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal", "Chandigarh", "Jammu & Kashmir", "Ladakh", "Puducherry",
];
