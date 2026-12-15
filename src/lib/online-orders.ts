import { db } from "@/db";
import { invoices, orders, orderEvents, payments } from "@/db/schema";
import { and, eq, lt } from "drizzle-orm";
import { cancelOrder } from "./order-service";
import { createPaymentLink, findPaymentLink, hostedCheckoutUrl, type PaymentLink } from "./razorpay";
import { formatPrice } from "./utils";
import { notifyCustomer, fireWebhooks } from "./notifications";

const RESERVATION_SECONDS = 30 * 60;

function expiration(createdAt: Date): number {
  return Math.floor(createdAt.getTime() / 1000) + RESERVATION_SECONDS;
}

type OnlineResult =
  | { status: "pending"; checkoutUrl: string }
  | { status: "confirmed" | "expired" | "unavailable" | "not_found" };

export async function onlineCheckout(orderNumber: string, email: string): Promise<OnlineResult> {
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders)
      .where(and(eq(orders.orderNumber, orderNumber), eq(orders.email, email.toLowerCase().trim())))
      .limit(1).for("update");
    if (!order) return { status: "not_found" };

    const [record] = await tx.select().from(payments).where(eq(payments.orderId, order.id)).limit(1);
    if (record?.gateway !== "razorpay") return { status: "not_found" };
    if (record.status === "captured") return { status: "confirmed" };
    const expiresAt = expiration(order.createdAt);
    if (record.status !== "created" || expiresAt <= Date.now() / 1000 || order.status !== "awaiting_payment") {
      return { status: "expired" };
    }

    if (record.checkoutUrl) return { status: "pending", checkoutUrl: record.checkoutUrl };
    const link = await findPaymentLink(orderNumber) ?? await createPaymentLink(orderNumber, record.amountCents, expiresAt);
    const checkoutUrl = hostedCheckoutUrl(link);
    if (
      link.status !== "created" || !checkoutUrl || link.amount !== record.amountCents ||
      link.reference_id !== orderNumber || link.currency !== "INR" || !/^plink_[a-zA-Z0-9]+$/.test(link.id)
    ) return { status: "unavailable" };

    await tx.update(payments).set({ gatewayLinkId: link.id, checkoutUrl, updatedAt: new Date() })
      .where(eq(payments.id, record.id));
    return { status: "pending", checkoutUrl };
  });
}

export type CapturedPayment = { id: string; status: string; amount: number; currency: string; method: string };

export async function confirmOnlinePayment(link: PaymentLink, paid: CapturedPayment) {
  const confirmed = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.orderNumber, link.reference_id)).limit(1).for("update");
    if (!order || order.status !== "awaiting_payment") return null;
    const [record] = await tx.select().from(payments).where(eq(payments.orderId, order.id)).limit(1);
    if (
      !record || record.gateway !== "razorpay" || record.status !== "created" ||
      (record.gatewayLinkId && record.gatewayLinkId !== link.id) ||
      record.amountCents !== link.amount || record.amountCents !== paid.amount ||
      link.amount_paid !== link.amount || link.status !== "paid" || paid.status !== "captured" ||
      link.currency !== "INR" || paid.currency !== "INR" ||
      !/^pay_[a-zA-Z0-9]+$/.test(paid.id)
    ) return null;

    await tx.update(payments).set({
      method: ["upi", "card", "netbanking", "wallet"].includes(paid.method) ? paid.method : "online",
      status: "captured", gatewayLinkId: link.id, gatewayPaymentId: paid.id, checkoutUrl: null, updatedAt: new Date(),
    }).where(eq(payments.id, record.id));
    await tx.update(orders).set({ status: "confirmed" }).where(eq(orders.id, order.id));
    await tx.insert(orderEvents).values({
      orderId: order.id, orderNumber: order.orderNumber, type: "payment_captured",
      fromStatus: "awaiting_payment", toStatus: "confirmed", actor: "system",
      message: "Razorpay payment confirmed", meta: { paymentId: paid.id, linkId: link.id },
    });
    const [document] = await tx.select({ number: invoices.invoiceNumber }).from(invoices).where(eq(invoices.orderId, order.id)).limit(1);
    return { order, invoiceNumber: document?.number };
  });
  if (!confirmed) return;

  const { order, invoiceNumber } = confirmed;
  const base = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || "";
  await notifyCustomer("order_confirmed", { email: order.email, name: order.fullName }, {
    orderNumber: order.orderNumber, totalCents: order.totalCents, paymentMethod: paid.method, invoiceNumber,
    invoiceUrl: `${base}/api/orders/invoice?orderNumber=${order.orderNumber}&email=${encodeURIComponent(order.email)}`,
    address: `${order.addressLine}\n${order.city} — ${order.zip}`,
    itemsText: order.items.map((item) => `• ${item.name} (${item.color}, ${item.size}) × ${item.qty} — ${formatPrice(item.priceCents * item.qty)}`).join("\n"),
    trackUrl: `${base}/track?orderNumber=${order.orderNumber}`,
  }).catch(() => {});
  await fireWebhooks("order.placed", {
    orderNumber: order.orderNumber, email: order.email, totalCents: order.totalCents, status: "confirmed", items: order.items,
  }).catch(() => {});
}

export async function expireOnlineOrder(link: PaymentLink) {
  if (!["expired", "cancelled"].includes(link.status) || link.amount_paid !== 0 || link.currency !== "INR") return;
  const [record] = await db.select().from(payments).where(and(
    eq(payments.orderNumber, link.reference_id), eq(payments.gateway, "razorpay"), eq(payments.amountCents, link.amount),
  )).limit(1);
  if (!record || record.status !== "created") return;
  const result = await cancelOrder(record.orderId, { expiredLinkId: link.id, reason: "Razorpay payment link expired or was cancelled" });
  if (!result.ok && result.status >= 500) throw new Error("Online reservation release failed");
}

export async function reconcileExpiredPayments() {
  const candidates = await db.select({ id: orders.id, orderNumber: orders.orderNumber }).from(orders)
    .where(and(eq(orders.status, "awaiting_payment"), lt(orders.createdAt, new Date(Date.now() - RESERVATION_SECONDS * 1000))))
    .orderBy(orders.id).limit(10);
  for (const order of candidates) {
    try {
      const link = await findPaymentLink(order.orderNumber);
      if (link) await expireOnlineOrder(link);
      else await cancelOrder(order.id, { expiredLinkId: "no_link", reason: "Online payment reservation expired" });
    } catch {
      console.error("[razorpay] Reservation reconciliation failed", order.orderNumber);
    }
  }
  return candidates.length;
}
