import { db } from "@/db";
import { orders, orderEvents, payments, invoices } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { adminAllowed, isAdminAuthenticated } from "@/lib/admin-auth";
import { enforceRateLimit, fail, json, readJson, isEmail, clientIp } from "@/lib/http";
import { placeOrder, cancelOrder, transitionOrder } from "@/lib/order-service";
import { INDIAN_STATES } from "@/lib/utils";
import { SHIPPING_OPTIONS } from "@/lib/checkout";
import { onlineCheckout } from "@/lib/online-orders";
import { razorpayMode } from "@/lib/razorpay";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * GET /api/orders?orderNumber=GNW-123&email=…   → one order + timeline + payment + invoice (customer tracking)
 * GET /api/orders                                → admin only: latest 50
 */
export async function GET(req: Request) {
  await ensureSeeded();
  const url = new URL(req.url);
  const orderNumber = url.searchParams.get("orderNumber")?.trim().toUpperCase();
  const email = url.searchParams.get("email")?.trim().toLowerCase();

  if (orderNumber) {
    const limited = enforceRateLimit(req, "track", 30, 60_000);
    if (limited) return limited;
    const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
    if (!order) return fail("Order not found for these details", 404);
    const emailMatches = Boolean(email) && order.email.toLowerCase() === email;
    if (!emailMatches && !(await isAdminAuthenticated())) return fail("Order not found for these details", 404);
    const [events, pay, inv] = await Promise.all([
      db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id)).orderBy(desc(orderEvents.id)),
      db.select().from(payments).where(eq(payments.orderId, order.id)).limit(1),
      db.select({ invoiceNumber: invoices.invoiceNumber, issuedAt: invoices.issuedAt }).from(invoices).where(eq(invoices.orderId, order.id)).limit(1),
    ]);
    return json({ ...order, timeline: events, payment: pay[0] ? { method: pay[0].method, status: pay[0].status, gatewayPaymentId: pay[0].gatewayPaymentId, amountCents: pay[0].amountCents, refundedCents: pay[0].refundedCents, gateway: pay[0].gateway } : null, invoice: pay[0]?.gateway === "razorpay" && pay[0].status !== "captured" ? null : inv[0] ?? null });
  }

  if (email) return fail("Enter your order number and checkout email.");

  if (!(await adminAllowed())) return fail("Unauthorized", 401);
  const rows = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(50);
  return json(rows);
}

/** POST /api/orders — storefront checkout (idempotent via `Idempotency-Key` header or body.idempotencyKey). */
export async function POST(req: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(req, "checkout", 10, 60_000);
  if (limited) return limited;

  const b = await readJson<Record<string, unknown>>(req);
  if (!b) return fail("Invalid request body");
  if (!isEmail(b.email) || String(b.email).trim().length > 160) return fail("Enter a valid email address");

  if (b.paymentMethod !== undefined && b.paymentMethod !== "cod" && b.paymentMethod !== "online") return fail("Choose a payment method.");
  const paymentMethod = b.paymentMethod === "online" ? "online" : "cod";
  if (paymentMethod === "online" && !razorpayMode()) return fail("Online payments are unavailable. Choose cash on delivery.", 503);
  const shippingId = b.shippingId ?? b.shippingMethod;
  const shipping = SHIPPING_OPTIONS.find((option) =>
    option.id === shippingId || shippingId === `${option.label} (COD)` || (option.id === "express" && shippingId === "Express Metro (COD)"));
  if (!shipping) return fail("Select an available shipping method.");

  const fullName = String(b.fullName ?? "").trim();
  const addressLine = String(b.addressLine ?? "").trim();
  const city = String(b.city ?? "").trim();
  const zip = String(b.zip ?? "").trim();
  const state = String(b.state ?? "");
  const phone = String(b.phone ?? addressLine.match(/Ph:\s*\+91\s*(\d{10})/)?.[1] ?? "").replace(/\D/g, "");
  if (!fullName || fullName.length > 120 || !addressLine || addressLine.length > 350 || !city || city.length > 80 ||
    !/^[1-9]\d{5}$/.test(zip) || !/^[6-9]\d{9}$/.test(phone) || !INDIAN_STATES.some((name) => name === state) ||
    (b.country !== undefined && b.country !== "India")) return fail("Enter a complete Indian shipping address and mobile number.");

  const items = b.items;
  if (!Array.isArray(items) || !items.length || items.length > 100 || items.some((item) =>
    !item || typeof item.slug !== "string" || typeof item.size !== "string" || typeof item.color !== "string" ||
    !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 50)) return fail("Check the products and quantities in your bag.");

  const idempotencyKey = req.headers.get("idempotency-key") ?? b.idempotencyKey ?? null;
  if (idempotencyKey !== null && (typeof idempotencyKey !== "string" || !/^[a-z0-9_-]{16,100}$/i.test(idempotencyKey))) {
    return fail("Invalid order request key.");
  }
  if (paymentMethod === "online" && idempotencyKey === null) return fail("Online checkout requires a request key.");
  const expectedTotalCents = b.expectedTotalCents;
  if (expectedTotalCents !== undefined && (typeof expectedTotalCents !== "number" || !Number.isSafeInteger(expectedTotalCents) || expectedTotalCents < 0)) return fail("Invalid order estimate.");

  const result = await placeOrder({
    email: String(b.email),
    fullName,
    phone,
    addressLine,
    city,
    state,
    zip,
    country: "India",
    shipping,
    paymentMethod,
    expectedTotalCents,
    promoCode: typeof b.promoCode === "string" ? b.promoCode : null,
    items: items.map(({ slug, size, color, qty }) => ({ slug, size, color, qty })),
    idempotencyKey,
    actor: "customer",
    source: "storefront",
  });

  if (!result.ok) return fail(result.error, result.status);
  if (result.paymentStatus === "created") {
    const checkout = await onlineCheckout(result.orderNumber, String(b.email)).catch(() => ({ status: "unavailable" as const }));
    return json({ ...result, checkout }, 201);
  }
  return json(result, 201);
}

/**
 * PATCH /api/orders
 *   { action: "cancel", orderNumber, email }          → customer self-service cancel
 *   { id, status, note?, courier?, awb? }              → admin status transition (state-machine validated)
 */
export async function PATCH(req: Request) {
  await ensureSeeded();
  const b = await readJson<Record<string, unknown>>(req);
  if (!b) return fail("Invalid request body");

  if (b.action === "cancel") {
    const limited = enforceRateLimit(req, "cancel", 10, 60_000);
    if (limited) return limited;
    const orderNumber = String(b.orderNumber ?? "").trim().toUpperCase();
    const email = String(b.email ?? "").trim().toLowerCase();
    if (!orderNumber || !isEmail(email)) return fail("Order number and email required");
    const [existing] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
    if (!existing) return fail("Order not found", 404);
    if (existing.email.toLowerCase() !== email) return fail("Order not found for these details", 404);
    const r = await cancelOrder(existing.id, { actor: "customer", reason: "Cancelled by customer" });
    if (!r.ok) return fail(r.error, r.status);
    return json(r.order);
  }

  if (!(await adminAllowed())) return fail("Unauthorized", 401);
  const id = Number(b.id);
  const status = String(b.status ?? "");
  if (!id || !status) return fail("Missing fields");
  const r = await transitionOrder(id, status, {
    actor: "admin",
    note: typeof b.note === "string" ? b.note : undefined,
    courier: typeof b.courier === "string" ? b.courier : undefined,
    awb: typeof b.awb === "string" ? b.awb : undefined,
    force: b.force === true,
  });
  if (!r.ok) return fail(r.error, r.status);
  audit({ action: "update", entity: "order", entityId: r.order.orderNumber, summary: `Status → ${status}`, ip: clientIp(req) });
  return json(r.order);
}
