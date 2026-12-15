import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "@/db";
import {
  orders,
  products,
  promoCodes,
  payments,
  invoices,
  orderEvents,
  idempotencyKeys,
  erpStockMovements,
  erpPurchaseOrders,
  erpSuppliers,
  subscribers,
  type Order,
} from "@/db/schema";
import { eq, sql, and, like } from "drizzle-orm";
import { notifyCustomer, enqueueNotification, fireWebhooks } from "./notifications";
import { COD_FEE, SHIPPING_OPTIONS, deliveryFee } from "./checkout";
import { getStoreSettings } from "./store-settings";
import { gstRateForUnitPrice, formatPrice } from "./utils";

export const ORDER_FLOW = ["confirmed", "packed", "shipped", "out_for_delivery", "delivered"] as const;
export type OrderStatus = (typeof ORDER_FLOW)[number] | "cancelled";

/** Allowed transitions (state machine). */
const TRANSITIONS: Record<string, string[]> = {
  confirmed: ["packed", "shipped", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "delivered"],
  out_for_delivery: ["delivered", "shipped"],
  delivered: [],
  cancelled: [],
};

export function canTransition(from: string, to: string) {
  return from === to || (TRANSITIONS[from] ?? []).includes(to);
}

export const REORDER_POINT = 20;
export const REORDER_QTY = 50;
export const HOME_STATE = process.env.STORE_GST_STATE || "Tamil Nadu"; // seller's GST state → CGST+SGST intra-state, IGST inter-state
export const HSN_TSHIRT = "6109"; // HSN for knitted T-shirts

const baseUrl = () => process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || "";

type CheckoutInput = {
  email: string;
  fullName: string;
  phone?: string;
  addressLine: string;
  city: string;
  state?: string;
  zip: string;
  country?: string;
  shipping: typeof SHIPPING_OPTIONS[number];
  paymentMethod?: "cod" | "online";
  expectedTotalCents?: number;
  promoCode?: string | null;
  items: Array<{ slug: string; size: string; color: string; qty: number }>;
  idempotencyKey?: string | null;
  actor?: "customer" | "admin";
  source?: string;
};

export type CheckoutResult = {
  ok: true;
  orderId: number;
  orderNumber: string;
  invoiceNumber: string;
  totalCents: number;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  shippingCents: number;
  paymentId: string;
  paymentStatus: string;
};

function genOrderNumber() {
  return `GNW-${randomBytes(9).toString("hex").toUpperCase()}`;
}

/** Indian financial year label, e.g. "2026-27" for dates from 1 Apr 2026. */
export function financialYear(d = new Date()) {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String(y + 1).slice(-2)}`;
}

function extractState(city: string) {
  const parts = city.split(",").map((s) => s.trim());
  return parts.length > 1 ? parts[parts.length - 1] : "";
}

/**
 * Full checkout pipeline in ONE transaction:
 *   validate → price server-side → promo → GST → reserve stock → order → payment → invoice → events
 * Then (after commit): notifications, webhooks, low-stock reorder automation.
 */
export async function placeOrder(input: CheckoutInput): Promise<CheckoutResult | { ok: false; error: string; status: number }> {
  const email = input.email.trim().toLowerCase();
  if (!email) return { ok: false, error: "Email is required", status: 400 };
  if (!input.fullName?.trim()) return { ok: false, error: "Customer name is required", status: 400 };
  if (!Array.isArray(input.items) || input.items.length === 0) return { ok: false, error: "Your bag is empty", status: 400 };
  const payMethod = input.paymentMethod ?? "cod";
  const online = payMethod === "online";
  const orderStatus = online ? "awaiting_payment" : "confirmed";
  const { freeShippingCents } = await getStoreSettings();
  const idempotencyKey = input.idempotencyKey
    ? createHash("sha256").update(JSON.stringify([email, input.idempotencyKey])).digest("hex")
    : null;

  let result: CheckoutResult;
  let lowStock: Array<{ id: number; slug: string; name: string; stock: number }> = [];
  let createdOrder: Order | null = null;
  let itemsForNotif: Array<{ name: string; size: string; color: string; qty: number; priceCents: number }> = [];

  try {
    result = await db.transaction(async (tx) => {
      if (idempotencyKey) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${idempotencyKey}, 0))`);
        const [previous] = await tx.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, idempotencyKey));
        if (previous) return previous.response as CheckoutResult;
      }
      // 1. Lock product rows and validate stock
      const slugs = [...new Set(input.items.map((i) => i.slug))];
      const prodRows = await tx.execute(
        sql`SELECT * FROM "products" WHERE "slug" IN (${sql.join(slugs.map((s) => sql`${s}`), sql`, `)}) ORDER BY "id" FOR UPDATE`
      );
      const bySlug = new Map<string, typeof products.$inferSelect>();
      for (const r of prodRows.rows as unknown as Array<Record<string, unknown>>) {
        bySlug.set(String(r.slug), {
          id: Number(r.id),
          slug: String(r.slug),
          name: String(r.name),
          tagline: (r.tagline as string | null) ?? null,
          description: String(r.description ?? ""),
          priceCents: Number(r.price_cents),
          compareAtCents: r.compare_at_cents === null ? null : Number(r.compare_at_cents),
          category: String(r.category),
          collection: String(r.collection),
          colors: (r.colors as string[]) ?? [],
          sizes: (r.sizes as string[]) ?? [],
          images: (r.images as string[]) ?? [],
          rating: String(r.rating),
          reviewCount: Number(r.review_count),
          badge: (r.badge as string | null) ?? null,
          featured: Boolean(r.featured),
          stock: Number(r.stock),
          views: Number(r.views),
          createdAt: new Date(String(r.created_at)),
        });
      }

      // Merge duplicate lines (same slug/size/color)
      const merged = new Map<string, { slug: string; size: string; color: string; qty: number }>();
      for (const it of input.items) {
        const qty = it.qty;
        const k = JSON.stringify([it.slug, it.size, it.color]);
        const cur = merged.get(k);
        if (cur) cur.qty += qty;
        else merged.set(k, { slug: it.slug, size: it.size, color: it.color, qty });
      }

      const qtyBySlug = new Map<string, number>();
      for (const it of merged.values()) qtyBySlug.set(it.slug, (qtyBySlug.get(it.slug) ?? 0) + it.qty);
      for (const [slug, qty] of qtyBySlug) {
        const p = bySlug.get(slug);
        if (!p) throw Object.assign(new Error(`Product no longer available: ${slug}`), { status: 400 });
        if (p.stock < qty) throw Object.assign(new Error(`Only ${p.stock} left of ${p.name}`), { status: 409 });
      }

      // 2. Server-side pricing
      const lineItems = [...merged.values()].map((it) => {
        const p = bySlug.get(it.slug)!;
        if (!p.sizes.includes(it.size) || !p.colors.includes(it.color)) {
          throw Object.assign(new Error(`Choose an available size and colour for ${p.name}`), { status: 409 });
        }
        return { slug: p.slug, name: p.name, size: it.size, color: it.color, qty: it.qty, priceCents: p.priceCents, image: p.images[0] || "" };
      });
      const subtotalCents = lineItems.reduce((s, l) => s + l.priceCents * l.qty, 0);

      // 3. Promo (validated + usage counted atomically)
      let discountCents = 0;
      let freeShip = false;
      let appliedPromo: string | null = null;
      if (input.promoCode) {
        const [promo] = await tx.select().from(promoCodes).where(eq(promoCodes.code, String(input.promoCode).trim().toUpperCase())).limit(1).for("update");
        if (promo && promo.active && subtotalCents >= promo.minSubtotalCents && (!promo.maxUses || promo.uses < promo.maxUses) &&
          (promo.code !== "BUNDLE15" || lineItems.reduce((sum, item) => sum + item.qty, 0) >= 3)) {
          if (promo.type === "percent") discountCents = Math.round((subtotalCents * Math.min(100, Math.max(0, promo.value))) / 100);
          else if (promo.type === "fixed") discountCents = Math.min(promo.value, subtotalCents);
          else if (promo.type === "freeship") freeShip = true;
          appliedPromo = promo.code;
          await tx.update(promoCodes).set({ uses: sql`${promoCodes.uses} + 1` }).where(eq(promoCodes.id, promo.id));
        } else {
          throw Object.assign(new Error("That promo is no longer available for this bag. Remove it or apply another code."), { status: 409 });
        }
      }

      // 4. Shipping + COD fee + GST (per-unit slab, proportional after discount)
      const shippingCents = deliveryFee(input.shipping, subtotalCents - discountCents, freeShippingCents, freeShip) + (online ? 0 : COD_FEE);

      const taxableBase = subtotalCents - discountCents;
      let taxCents = 0;
      const invoiceLines: Array<{ description: string; hsn: string; qty: number; unitCents: number; taxableCents: number; gstRate: number; gstCents: number }> = [];
      for (const l of lineItems) {
        const line = l.priceCents * l.qty;
        const share = subtotalCents > 0 ? line / subtotalCents : 0;
        const taxable = Math.round(taxableBase * share);
        const rate = gstRateForUnitPrice(l.priceCents);
        const gst = Math.round(taxable * rate);
        taxCents += gst;
        invoiceLines.push({ description: `${l.name} (${l.color}, ${l.size})`, hsn: HSN_TSHIRT, qty: l.qty, unitCents: l.priceCents, taxableCents: taxable, gstRate: rate, gstCents: gst });
      }
      const totalCents = taxableBase + shippingCents + taxCents;
      if (input.expectedTotalCents !== undefined && input.expectedTotalCents !== totalCents) {
        throw Object.assign(new Error("Your order total changed. Review current prices and shipping before placing the order."), { status: 409 });
      }

      // 5. Reserve stock + ledger
      for (const [slug, qty] of qtyBySlug) {
        const p = bySlug.get(slug)!;
        const next = p.stock - qty;
        await tx.update(products).set({ stock: next }).where(eq(products.id, p.id));
        if (next < REORDER_POINT) lowStock.push({ id: p.id, slug: p.slug, name: p.name, stock: next });
      }

      // 6. Order
      const orderNumber = genOrderNumber();
      const customerState = input.state || extractState(input.city) || HOME_STATE;
      const cityField = input.state && !input.city.includes(",") ? `${input.city}, ${input.state}` : input.city;
      const addressLine = input.phone && !input.addressLine.includes("Ph:") ? `${input.addressLine} · Ph: +91 ${input.phone}` : input.addressLine;
      const methodLabel = `${input.shipping.label} (${online ? "Online" : "COD"})`;

      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber,
          email,
          fullName: input.fullName.trim(),
          addressLine,
          city: cityField,
          zip: input.zip,
          country: input.country || "India",
          shippingMethod: methodLabel,
          subtotalCents,
          shippingCents,
          taxCents,
          discountCents,
          promoCode: appliedPromo,
          totalCents,
          status: orderStatus,
          items: lineItems,
        })
        .returning();
      createdOrder = order;
      itemsForNotif = lineItems;

      for (const [slug, qty] of qtyBySlug) {
        const p = bySlug.get(slug)!;
        await tx.insert(erpStockMovements).values({
          productId: p.id,
          productSlug: p.slug,
          productName: p.name,
          type: "sale",
          delta: -qty,
          balanceAfter: p.stock - qty,
          reference: orderNumber,
          warehouseCode: "MUM-MAIN",
          note: `Sold via ${input.source ?? "storefront"}`,
        });
      }

      // 7. Record the balance to collect on delivery
      const paymentStatus = online ? "created" : "pending_cod";
      const gatewayPaymentId = randomUUID();
      await tx.insert(payments).values({
        orderId: order.id,
        orderNumber,
        method: payMethod,
        gateway: online ? "razorpay" : "cod",
        gatewayPaymentId,
        amountCents: totalCents,
        status: paymentStatus,
      });

      // 8. GST invoice (sequential per financial year, intra vs inter-state split)
      const fy = financialYear();
      const prefix = `GW/${fy}/`;
      const seqRow = await tx.execute(sql`
        INSERT INTO app_meta (key, value)
        SELECT ${"invoice_seq_" + fy}, (coalesce(max(substring(invoice_number from '[0-9]+$')::bigint), 0) + 1)::text
        FROM invoices WHERE invoice_number LIKE ${prefix + "%"}
        ON CONFLICT (key) DO UPDATE SET value = (app_meta.value::bigint + 1)::text, updated_at = now()
        RETURNING value
      `);
      const seq = Number(seqRow.rows[0].value);
      const invoiceNumber = `${prefix}${String(seq).padStart(5, "0")}`;
      const intra = customerState.toLowerCase() === HOME_STATE.toLowerCase();
      await tx.insert(invoices).values({
        invoiceNumber,
        orderId: order.id,
        orderNumber,
        customerName: order.fullName,
        customerEmail: email,
        billingAddress: `${addressLine}, ${cityField} — ${input.zip}, India`,
        placeOfSupply: customerState,
        taxableCents: taxableBase,
        cgstCents: intra ? Math.round(taxCents / 2) : 0,
        sgstCents: intra ? taxCents - Math.round(taxCents / 2) : 0,
        igstCents: intra ? 0 : taxCents,
        shippingCents,
        totalCents,
        lines: invoiceLines,
      });

      // 9. Events
      await tx.insert(orderEvents).values([
        { orderId: order.id, orderNumber, type: "placed", toStatus: orderStatus, actor: input.actor ?? "customer", message: `Order placed via ${input.source ?? "storefront"} · ${lineItems.reduce((a, l) => a + l.qty, 0)} items · ${formatPrice(totalCents)}`, meta: { paymentMethod: payMethod } },
        { orderId: order.id, orderNumber, type: "payment_pending", actor: "system", message: online ? "Awaiting online payment" : `Cash on delivery — ${formatPrice(totalCents)} to be collected`, meta: { gatewayPaymentId } },
        ...(!online ? [{ orderId: order.id, orderNumber, type: "invoice_issued", actor: "system", message: `Order document ${invoiceNumber} issued`, meta: { invoiceNumber } }] : []),
      ]);

      const res: CheckoutResult = { ok: true, orderId: order.id, orderNumber, invoiceNumber, totalCents, subtotalCents, discountCents, taxCents, shippingCents, paymentId: gatewayPaymentId, paymentStatus };
      if (idempotencyKey) {
        await tx.insert(idempotencyKeys).values({ key: idempotencyKey, scope: "checkout", response: res });
      }
      return res;
    });
  } catch (e) {
    const err = e as { message?: string; status?: number };
    if (!err.status) console.error("[checkout] Order transaction failed", e);
    return { ok: false, error: err.status ? err.message ?? "Failed to place order" : "Failed to place order. Please try again.", status: err.status ?? 500 };
  }

  // ---------- Post-commit side effects (best effort) ----------
  if (!createdOrder || online) return result;
  const o: Order = createdOrder;
  const base = baseUrl();
  const phone = (o.addressLine.match(/Ph:\s*\+91\s*(\d{10})/) ?? [])[1];
  await notifyCustomer(
    "order_confirmed",
    { email: o.email, phone, name: o.fullName },
    {
      orderNumber: o.orderNumber,
      totalCents: o.totalCents,
      paymentMethod: payMethod,
      invoiceNumber: result.invoiceNumber,
      invoiceUrl: `${base}/api/orders/invoice?orderNumber=${o.orderNumber}&email=${encodeURIComponent(o.email)}`,
      trackUrl: `${base}/track`,
      address: `${o.addressLine}\n${o.city} — ${o.zip}`,
      itemsText: itemsForNotif.map((l) => `• ${l.name} (${l.color}, ${l.size}) × ${l.qty} — ${formatPrice(l.priceCents * l.qty)}`).join("\n"),
    }
  ).catch(() => {});

  await fireWebhooks("order.placed", { orderNumber: o.orderNumber, email: o.email, totalCents: o.totalCents, status: o.status, items: itemsForNotif }).catch(() => {});

  if (lowStock.length) await handleLowStock(lowStock).catch(() => {});

  return result;
}

/** Auto-create a draft PO + alert when a SKU falls below the reorder point (once per SKU while a draft is open). */
export async function handleLowStock(items: Array<{ id: number; slug: string; name: string; stock: number }>) {
  const [supplier] = await db.select().from(erpSuppliers).where(eq(erpSuppliers.status, "active")).orderBy(erpSuppliers.id).limit(1);
  const adminEmail = process.env.ADMIN_ALERT_EMAIL || "ops@gearandwear.in";

  for (const it of items) {
    const [open] = await db
      .select({ id: erpPurchaseOrders.id, poNumber: erpPurchaseOrders.poNumber })
      .from(erpPurchaseOrders)
      .where(and(eq(erpPurchaseOrders.status, "draft"), like(erpPurchaseOrders.notes, `%auto-reorder:${it.slug}%`)))
      .limit(1);
    if (open) continue;

    const [p] = await db.select().from(products).where(eq(products.id, it.id)).limit(1);
    if (!p) continue;
    const unitCost = Math.round(p.priceCents * 0.38);
    const poNumber = `PO-${Math.floor(1000 + Math.random() * 9000)}`;
    await db.insert(erpPurchaseOrders).values({
      poNumber,
      supplierId: supplier?.id ?? null,
      supplierName: supplier?.name ?? "Tiruppur Knit & Dye Mills",
      warehouseCode: "MUM-MAIN",
      status: "draft",
      expectedDate: new Date(Date.now() + (supplier?.leadTimeDays ?? 10) * 86400000).toISOString().slice(0, 10),
      totalCents: unitCost * REORDER_QTY,
      notes: `auto-reorder:${it.slug} — created because stock fell to ${it.stock} (reorder point ${REORDER_POINT})`,
      items: [{ productId: p.id, slug: p.slug, name: p.name, qty: REORDER_QTY, unitCostCents: unitCost }],
    });
    await enqueueNotification({
      channel: "email",
      recipient: adminEmail,
      template: "low_stock",
      payload: { productName: p.name, stock: it.stock, reorderPoint: REORDER_POINT, suggestedQty: REORDER_QTY, supplier: supplier?.name, poNumber, warehouse: "MUM-MAIN" },
    });
    await fireWebhooks("inventory.low_stock", { slug: p.slug, name: p.name, stock: it.stock, poNumber });
  }
}

/** Change order status with state-machine validation, event, notification and webhook. */
export async function transitionOrder(
  orderId: number,
  toStatus: string,
  opts: { actor?: "admin" | "customer" | "system"; note?: string; courier?: string; awb?: string; force?: boolean } = {}
): Promise<{ ok: true; order: Order } | { ok: false; error: string; status: number }> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return { ok: false, error: "Order not found", status: 404 };
  if (order.status === toStatus) return { ok: true, order };
  if (order.status === "awaiting_payment") return { ok: false, error: "Wait for Razorpay payment confirmation before fulfilling this order.", status: 409 };
  if (!opts.force && !canTransition(order.status, toStatus)) {
    return { ok: false, error: `Cannot move order from "${order.status.replace(/_/g, " ")}" to "${toStatus.replace(/_/g, " ")}"`, status: 409 };
  }
  if (toStatus === "cancelled") return cancelOrder(orderId, { actor: opts.actor, reason: opts.note });

  const [updated] = await db.update(orders).set({ status: toStatus }).where(and(eq(orders.id, orderId), eq(orders.status, order.status))).returning();
  if (!updated) return { ok: false, error: "Order status changed. Refresh and try again.", status: 409 };

  // COD: collecting cash on delivery marks payment collected
  if (toStatus === "delivered") {
    await db.update(payments).set({ status: "collected", updatedAt: new Date() }).where(and(eq(payments.orderId, orderId), eq(payments.status, "pending_cod")));
  }

  await db.insert(orderEvents).values({
    orderId,
    orderNumber: order.orderNumber,
    type: "status_changed",
    fromStatus: order.status,
    toStatus,
    actor: opts.actor ?? "admin",
    message: opts.note || `Status changed to ${toStatus.replace(/_/g, " ")}${opts.courier ? ` via ${opts.courier}` : ""}${opts.awb ? ` (AWB ${opts.awb})` : ""}`,
    meta: { courier: opts.courier, awb: opts.awb },
  });

  const template =
    toStatus === "packed" ? "order_packed" : toStatus === "shipped" ? "order_shipped" : toStatus === "out_for_delivery" ? "order_out_for_delivery" : toStatus === "delivered" ? "order_delivered" : null;
  if (template) {
    const phone = (order.addressLine.match(/Ph:\s*\+91\s*(\d{10})/) ?? [])[1];
    const base = baseUrl();
    await notifyCustomer(template, { email: order.email, phone, name: order.fullName }, {
      orderNumber: order.orderNumber,
      totalCents: order.totalCents,
      paymentMethod: /COD/.test(order.shippingMethod) ? "cod" : "prepaid",
      courier: opts.courier ?? "Delhivery",
      awb: opts.awb,
      trackUrl: `${base}/track`,
      reviewUrl: `${base}/product/${(order.items[0]?.slug ?? "")}#reviews`,
      warehouse: "Mumbai",
    }).catch(() => {});
  }
  await fireWebhooks(`order.${toStatus}`, { orderNumber: order.orderNumber, from: order.status, to: toStatus }).catch(() => {});
  return { ok: true, order: updated };
}

/** Cancel + restock + refund (atomic), then notify. */
export async function cancelOrder(
  orderId: number,
  opts: { actor?: "admin" | "customer" | "system"; reason?: string; expiredLinkId?: string } = {}
): Promise<{ ok: true; order: Order } | { ok: false; error: string; status: number }> {
  try {
    const updated = await db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1).for("update");
      if (!order) throw Object.assign(new Error("Order not found"), { status: 404 });
      if (order.status === "cancelled") return { row: order, refundCents: 0, changed: false };
      if (opts.actor === "customer" && !["confirmed", "packed"].includes(order.status)) {
        throw Object.assign(new Error(`Cannot cancel once the order is ${order.status.replace(/_/g, " ")}`), { status: 409 });
      }
      if (["delivered"].includes(order.status) && opts.actor !== "admin") {
        throw Object.assign(new Error("Delivered orders cannot be cancelled"), { status: 409 });
      }

      const [pay] = await tx.select().from(payments).where(eq(payments.orderId, orderId)).limit(1);
      if (pay?.gateway === "razorpay" && (
        !opts.expiredLinkId || pay.status !== "created" || order.status !== "awaiting_payment" ||
        (pay.gatewayLinkId && pay.gatewayLinkId !== opts.expiredLinkId)
      )) {
        throw Object.assign(new Error("Manage online payment cancellation or refunds in Razorpay."), { status: 409 });
      }

      const [row] = await tx.update(orders).set({ status: "cancelled" }).where(eq(orders.id, orderId)).returning();

      for (const it of order.items ?? []) {
        if (!it.slug || !(it.qty > 0)) continue;
        const [p] = await tx.update(products).set({ stock: sql`${products.stock} + ${it.qty}` }).where(eq(products.slug, it.slug)).returning();
        if (!p) continue;
        await tx.insert(erpStockMovements).values({
          productId: p.id, productSlug: p.slug, productName: p.name, type: "cancel_restock", delta: it.qty, balanceAfter: p.stock,
          reference: order.orderNumber, warehouseCode: "MUM-MAIN", note: `Restocked after cancellation${opts.reason ? `: ${opts.reason}` : ""}`,
        });
      }

      let refundCents = 0;
      if (pay && pay.status === "captured") {
        refundCents = pay.amountCents;
        await tx.update(payments).set({ status: "refunded", refundedCents: pay.amountCents, updatedAt: new Date() }).where(eq(payments.id, pay.id));
      } else if (pay) {
        await tx.update(payments).set({ status: "failed", checkoutUrl: null, updatedAt: new Date() }).where(eq(payments.id, pay.id));
      }

      if (order.promoCode) {
        await tx.update(promoCodes).set({ uses: sql`greatest(0, ${promoCodes.uses} - 1)` }).where(eq(promoCodes.code, order.promoCode));
      }

      await tx.insert(orderEvents).values([
        { orderId, orderNumber: order.orderNumber, type: "cancelled", fromStatus: order.status, toStatus: "cancelled", actor: opts.actor ?? "admin", message: opts.reason || "Order cancelled", meta: {} },
        ...(refundCents ? [{ orderId, orderNumber: order.orderNumber, type: "refunded", actor: "system" as const, message: `Refund of ${formatPrice(refundCents)} initiated to original payment method`, meta: { refundCents } }] : []),
      ]);

      return { row, refundCents, changed: true };
    });

    const { row: cancelled, refundCents } = updated;
    if (!updated.changed) return { ok: true, order: cancelled };
    const updatedOrder = cancelled;
    const phone = (updatedOrder.addressLine.match(/Ph:\s*\+91\s*(\d{10})/) ?? [])[1];
    await notifyCustomer("order_cancelled", { email: updatedOrder.email, phone, name: updatedOrder.fullName }, { orderNumber: updatedOrder.orderNumber, refundCents, reason: opts.reason }).catch(() => {});
    await fireWebhooks("order.cancelled", { orderNumber: updatedOrder.orderNumber, refundCents }).catch(() => {});
    return { ok: true, order: updatedOrder };
  } catch (e) {
    const err = e as { message?: string; status?: number };
    return { ok: false, error: err.message ?? "Failed to cancel order", status: err.status ?? 500 };
  }
}

/** Notify everyone on a product's waitlist when it comes back in stock. */
export async function notifyWaitlist(productSlug: string) {
  const [p] = await db.select().from(products).where(eq(products.slug, productSlug)).limit(1);
  if (!p || p.stock <= 0) return 0;
  const subs = await db.select().from(subscribers).where(eq(subscribers.source, `waitlist:${productSlug}`));
  for (const s of subs) {
    await enqueueNotification({ channel: "email", recipient: s.email, template: "waitlist_restock", payload: { productName: p.name, productUrl: `${baseUrl()}/product/${p.slug}` } });
    await db.update(subscribers).set({ source: `waitlist-notified:${productSlug}` }).where(eq(subscribers.id, s.id));
  }
  return subs.length;
}
