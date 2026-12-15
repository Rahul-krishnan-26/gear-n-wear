import { onlineCheckout } from "@/lib/online-orders";
import { json, fail, enforceRateLimit, isEmail, readJson } from "@/lib/http";
import { ensureSeeded } from "@/lib/seed";
import { razorpayMode } from "@/lib/razorpay";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "resume-payment", 12, 60_000);
  if (limited) return limited;
  if (!razorpayMode()) return fail("Online payments are unavailable right now.", 503);
  const body = await readJson<{ orderNumber?: string; email?: string }>(request);
  const number = typeof body?.orderNumber === "string" ? body.orderNumber.toUpperCase().trim() : "";
  if (!/^GNW-[A-F0-9]{18}$/.test(number) || !isEmail(body?.email)) return fail("Enter your order number and checkout email.");

  await ensureSeeded();
  try {
    const result = await onlineCheckout(number, body!.email!);
    if (result.status === "not_found") return fail("Order not found for these details", 404);
    return json(result);
  } catch {
    return fail("Razorpay is temporarily unavailable. Try again shortly.", 503);
  }
}
