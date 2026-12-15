import { db } from "@/db";
import { orders, products, notifications, idempotencyKeys, erpPurchaseOrders } from "@/db/schema";
import { sql, lt, and, eq, gte } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { adminAllowed } from "@/lib/admin-auth";
import { processNotificationQueue, enqueueNotification } from "@/lib/notifications";
import { handleLowStock, REORDER_POINT } from "@/lib/order-service";
import { fail, json } from "@/lib/http";
import { reconcileExpiredPayments } from "@/lib/online-orders";
import { razorpayMode } from "@/lib/razorpay";
import { formatPrice } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Background jobs. Call from an external scheduler (Vercel Cron, GitHub Actions, cron-job.org):
 *   GET /api/cron?job=all            — run everything
 *   GET /api/cron?job=notifications  — drain email/SMS queue
 *   GET /api/cron?job=low-stock      — scan inventory, auto-draft POs
 *   GET /api/cron?job=digest         — daily ops digest email
 *   GET /api/cron?job=cleanup        — purge old idempotency keys & sent notifications
 * Auth: `Authorization: Bearer $CRON_SECRET` header, or an admin session.
 */
export async function GET(req: Request) {
  await ensureSeeded();
  const secret = process.env.CRON_SECRET;
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const authorized = (secret && bearer === secret) || (await adminAllowed());
  if (!authorized) return fail("Unauthorized", 401);

  const job = new URL(req.url).searchParams.get("job") ?? "all";
  const out: Record<string, unknown> = { job, ranAt: new Date().toISOString() };

  if (razorpayMode() && (job === "all" || job === "payments")) out.expiredPaymentsScanned = await reconcileExpiredPayments();

  if (job === "all" || job === "low-stock") {
    const low = await db.select().from(products).where(lt(products.stock, REORDER_POINT));
    await handleLowStock(low.map((p) => ({ id: p.id, slug: p.slug, name: p.name, stock: p.stock })));
    out.lowStock = { scanned: low.length, skus: low.map((p) => `${p.slug}:${p.stock}`) };
  }

  if (job === "all" || job === "digest") {
    const since = new Date(Date.now() - 86400000);
    const dayOrders = await db.select().from(orders).where(gte(orders.createdAt, since));
    const paid = dayOrders.filter((o) => !["cancelled", "awaiting_payment"].includes(o.status));
    const revenue = paid.reduce((s, o) => s + o.totalCents, 0);
    const units = paid.reduce((s, o) => s + (o.items ?? []).reduce((a, i) => a + i.qty, 0), 0);
    const openPos = await db.select().from(erpPurchaseOrders).where(eq(erpPurchaseOrders.status, "draft"));
    const low = await db.select({ name: products.name, stock: products.stock }).from(products).where(lt(products.stock, REORDER_POINT));
    const date = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
    const body = [
      `GEAR & WEAR — Daily ops digest for ${date}`,
      ``,
      `Revenue (24h): ${formatPrice(revenue)}  ·  Orders: ${paid.length} (${dayOrders.length - paid.length} cancelled)  ·  Units: ${units}`,
      `AOV: ${paid.length ? formatPrice(Math.round(revenue / paid.length)) : "—"}`,
      ``,
      `Low stock (< ${REORDER_POINT}): ${low.length ? low.map((l) => `${l.name} (${l.stock})`).join(", ") : "none"}`,
      `Draft POs awaiting approval: ${openPos.length}${openPos.length ? " — " + openPos.map((p) => p.poNumber).join(", ") : ""}`,
      ``,
      `Open Admin → ERP to approve purchase orders.`,
    ].join("\n");
    await enqueueNotification({ channel: "email", recipient: process.env.ADMIN_ALERT_EMAIL || "ops@gearandwear.in", template: "daily_digest", payload: { date, revenueCents: revenue, orderCount: paid.length, body } });
    out.digest = { revenueCents: revenue, orders: paid.length, units, lowStock: low.length, draftPos: openPos.length };
  }

  if (job === "all" || job === "cleanup") {
    const cutoff = new Date(Date.now() - 7 * 86400000);
    const k = await db.delete(idempotencyKeys).where(lt(idempotencyKeys.createdAt, cutoff)).returning({ key: idempotencyKeys.key });
    const n = await db.delete(notifications).where(and(eq(notifications.status, "sent"), lt(notifications.createdAt, new Date(Date.now() - 30 * 86400000)))).returning({ id: notifications.id });
    out.cleanup = { idempotencyKeysPurged: k.length, sentNotificationsPurged: n.length };
  }

  if (job === "all" || job === "notifications") {
    out.notifications = await processNotificationQueue(50);
  }

  const [{ queued }] = (await db.execute(sql`SELECT count(*)::int AS queued FROM "notifications" WHERE status='queued'`)).rows as Array<{ queued: number }>;
  out.queueDepth = queued;
  return json(out);
}
