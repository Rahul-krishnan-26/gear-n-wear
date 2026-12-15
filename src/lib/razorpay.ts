import { createHmac, timingSafeEqual } from "node:crypto";

export type PaymentLink = {
  id: string;
  reference_id: string;
  amount: number;
  amount_paid: number;
  currency: string;
  status: string;
  short_url: string;
};

export function razorpayMode(): "test" | "live" | null {
  const id = process.env.RAZORPAY_KEY_ID;
  if (!process.env.RAZORPAY_KEY_SECRET || !process.env.RAZORPAY_WEBHOOK_SECRET) return null;
  if (id?.startsWith("rzp_test_")) return "test";
  if (id?.startsWith("rzp_live_")) return "live";
  return null;
}

export function validRazorpaySignature(body: string, signature: string | null): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const digest = createHmac("sha256", secret).update(body).digest();
  return timingSafeEqual(digest, Buffer.from(signature, "hex"));
}

async function razorpayRequest<T>(path: string, body?: object): Promise<T> {
  if (!razorpayMode()) throw new Error("Razorpay is unavailable");
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const response = await fetch(`https://api.razorpay.com/v1/payment_links${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(7_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Razorpay responded with HTTP ${response.status}`);
  return response.json();
}

export async function findPaymentLink(reference: string): Promise<PaymentLink | undefined> {
  const { payment_links } = await razorpayRequest<{ payment_links: PaymentLink[] }>(
    `?reference_id=${encodeURIComponent(reference)}`,
  );
  return payment_links.find((link) => link.reference_id === reference);
}

export async function createPaymentLink(reference: string, amount: number, expiresAt: number): Promise<PaymentLink> {
  const base = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  const callback = base ? new URL("/track", base) : null;
  if (callback) callback.searchParams.set("orderNumber", reference);
  try {
    return await razorpayRequest<PaymentLink>("", {
      amount,
      currency: "INR",
      accept_partial: false,
      reference_id: reference,
      description: `Gear N Wear order ${reference}`,
      expire_by: expiresAt,
      notify: { sms: false, email: false },
      reminder_enable: false,
      ...(callback?.protocol === "https:" ? { callback_url: callback.toString(), callback_method: "get" } : {}),
    });
  } catch (error) {
    // A timed-out create may already have committed at the gateway.
    const existing = await findPaymentLink(reference);
    if (existing) return existing;
    throw error;
  }
}

export function hostedCheckoutUrl(link: PaymentLink): string | null {
  try {
    const url = new URL(link.short_url);
    return url.protocol === "https:" && ["rzp.io", "rzp.in", "pay.razorpay.com"].includes(url.hostname) && !url.username && !url.password
      ? url.href : null;
  } catch {
    return null;
  }
}
