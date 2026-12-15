import { ensureSeeded } from "@/lib/seed";
import { fail, json } from "@/lib/http";
import { validRazorpaySignature, type PaymentLink } from "@/lib/razorpay";
import { confirmOnlinePayment, expireOnlineOrder, type CapturedPayment } from "@/lib/online-orders";

export async function POST(request: Request) {
  const raw = await request.text();
  if (!validRazorpaySignature(raw, request.headers.get("x-razorpay-signature"))) return fail("Invalid signature", 401);

  let event: { event?: string; payload?: { payment_link?: { entity?: PaymentLink }; payment?: { entity?: CapturedPayment } } };
  try {
    event = JSON.parse(raw);
  } catch {
    return fail("Invalid event");
  }
  const link = event?.payload?.payment_link?.entity;
  if (!link || !/^GNW-[A-F0-9]{18}$/.test(link.reference_id) || !/^plink_[a-zA-Z0-9]+$/.test(link.id)) return json({ received: true });

  await ensureSeeded();
  if (event.event === "payment_link.paid" && event.payload?.payment?.entity) {
    await confirmOnlinePayment(link, event.payload.payment.entity);
  } else if (["payment_link.expired", "payment_link.cancelled"].includes(event.event ?? "")) {
    await expireOnlineOrder(link);
  }
  return json({ received: true });
}
