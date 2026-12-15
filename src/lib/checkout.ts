export const COD_FEE = 4900;

export const SHIPPING_OPTIONS = [
  { id: "standard", label: "Standard", desc: "Estimated delivery in 3–6 business days", price: 9900 },
  { id: "express", label: "Express", desc: "Estimated delivery in 1–2 business days", price: 19900 },
] as const;

export function deliveryFee(method: typeof SHIPPING_OPTIONS[number], subtotal: number, threshold: number, freeShipping: boolean): number {
  return freeShipping || (method.id === "standard" && subtotal >= threshold) ? 0 : method.price;
}
