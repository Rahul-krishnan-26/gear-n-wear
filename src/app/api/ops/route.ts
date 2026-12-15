import { db } from "@/db";
import { notifications, auditLogs, webhookEndpoints, orderEvents, payments, invoices } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { adminAllowed, adminLoginEnabled } from "@/lib/admin-auth";
import { fail, json, readJson, clientIp, isEmail } from "@/lib/http";
import {
  processNotificationQueue,
  fireWebhooks,
  getEmailProviderInfo,
  saveGoogleScriptConfig,
  testGoogleScriptEmail,
} from "@/lib/notifications";
import { audit } from "@/lib/audit";
import { randomBytes } from "node:crypto";

export const dynamic = "force-dynamic";

/** GET /api/ops — operations console data: notification queue, audit log, webhooks, payments, recent order events. */
export async function GET(req: Request) {
  await ensureSeeded();
  if (!(await adminAllowed())) return fail("Unauthorized", 401);
  const url = new URL(req.url);
  const orderId = url.searchParams.get("orderId");

  if (orderId) {
    const events = await db.select().from(orderEvents).where(eq(orderEvents.orderId, Number(orderId))).orderBy(desc(orderEvents.id));
    const [pay] = await db.select().from(payments).where(eq(payments.orderId, Number(orderId))).limit(1);
    const [inv] = await db.select().from(invoices).where(eq(invoices.orderId, Number(orderId))).limit(1);
    return json({ events, payment: pay ?? null, invoice: inv ?? null });
  }

  const [notifs, audits, hooks, pays, counts, emailInfo] = await Promise.all([
    db.select().from(notifications).orderBy(desc(notifications.id)).limit(60),
    db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(80),
    db.select().from(webhookEndpoints).orderBy(desc(webhookEndpoints.id)),
    db.select().from(payments).orderBy(desc(payments.id)).limit(60),
    db.execute(sql`SELECT
        (SELECT count(*)::int FROM notifications WHERE status='queued') AS queued,
        (SELECT count(*)::int FROM notifications WHERE status='sent') AS sent,
        (SELECT count(*)::int FROM notifications WHERE status='failed') AS failed,
        (SELECT coalesce(sum(amount_cents),0)::int FROM payments WHERE status IN ('captured','collected')) AS captured_cents,
        (SELECT coalesce(sum(amount_cents),0)::int FROM payments WHERE status='pending_cod') AS pending_cod_cents,
        (SELECT coalesce(sum(refunded_cents),0)::int FROM payments) AS refunded_cents,
        (SELECT count(*)::int FROM invoices) AS invoices`),
    getEmailProviderInfo(),
  ]);
  return json({
    notifications: notifs,
    auditLogs: audits,
    webhooks: hooks.map((h) => ({ ...h, secret: h.secret ? `${h.secret.slice(0, 6)}…` : "" })),
    payments: pays,
    stats: counts.rows[0],
    env: {
      emailProvider: emailInfo.provider,
      googleScriptUrl: emailInfo.googleScriptUrl,
      googleScriptSource: emailInfo.googleScriptSource,
      googleScriptSecretSet: emailInfo.googleScriptSecretSet,
      googleScriptReady: emailInfo.googleScriptReady,
      smsProvider: process.env.MSG91_AUTH_KEY ? "msg91" : "not configured",
      cronSecretSet: Boolean(process.env.CRON_SECRET),
      adminLogin: adminLoginEnabled(),
    },
  });
}

/**
 * POST /api/ops
 *   { action: "processQueue" }                                   → drain notifications now
 *   { action: "retryNotification", id }                          → requeue a failed notification
 *   { action: "saveGoogleScript", url, secret? }                 → configure Google Apps Script Web App email relay
 *   { action: "testEmail", to }                                  → send a test email via Google Apps Script
 *   { action: "createWebhook", url, events?: string[] }          → register endpoint (returns full secret once)
 *   { action: "toggleWebhook", id, active }
 *   { action: "deleteWebhook", id }
 *   { action: "testWebhook", id }                                → fire a ping event
 */
export async function POST(req: Request) {
  await ensureSeeded();
  if (!(await adminAllowed())) return fail("Unauthorized", 401);
  const b = await readJson<Record<string, unknown>>(req);
  if (!b) return fail("Invalid request body");
  const ip = clientIp(req);

  switch (b.action) {
    case "processQueue": {
      const r = await processNotificationQueue(100);
      audit({ action: "update", entity: "notifications", summary: `Queue processed: ${r.sent} sent, ${r.failed} failed`, ip });
      return json(r);
    }
    case "retryNotification": {
      const [row] = await db.update(notifications).set({ status: "queued", attempts: 0, lastError: "" }).where(sql`${notifications.id} = ${Number(b.id)} AND ${notifications.status} = 'failed'`).returning();
      if (!row) return fail("Notification not found", 404);
      return json(row);
    }
    case "saveGoogleScript": {
      try {
        const cfg = await saveGoogleScriptConfig(String(b.url ?? ""), b.secret !== undefined ? String(b.secret) : undefined);
        audit({ action: "update", entity: "email_config", summary: cfg.url ? "Configured Google Apps Script email URL" : "Cleared Google Apps Script email URL", ip });
        return json({ ok: true, googleScriptUrl: cfg.url, googleScriptSource: cfg.source, googleScriptSecretSet: Boolean(cfg.secret) });
      } catch (e) {
        return fail(e instanceof Error ? e.message : "Invalid Google Script URL");
      }
    }
    case "testEmail": {
      const to = String(b.to ?? "").trim();
      if (!isEmail(to) || /[,;]/.test(to)) return fail("Valid recipient email required");
      try {
        const res = await testGoogleScriptEmail(to);
        audit({ action: "create", entity: "email_test", summary: `Test email sent to ${to} via Google Apps Script`, ip });
        return json(res);
      } catch (e) {
        return fail(e instanceof Error ? e.message : "Failed to send test email", 502);
      }
    }
    case "createWebhook": {
      const url = String(b.url ?? "").trim();
      if (!/^https?:\/\//i.test(url)) return fail("Webhook URL must start with http(s)://");
      const events = Array.isArray(b.events) && b.events.length ? b.events.map(String) : ["order.placed", "order.shipped", "order.cancelled", "inventory.low_stock"];
      const secret = `whsec_${randomBytes(18).toString("hex")}`;
      const [row] = await db.insert(webhookEndpoints).values({ url, events, secret, active: true }).returning();
      audit({ action: "create", entity: "webhook", entityId: row.id, summary: url, ip });
      return json({ ...row, secret }, 201);
    }
    case "toggleWebhook": {
      const [row] = await db.update(webhookEndpoints).set({ active: Boolean(b.active) }).where(eq(webhookEndpoints.id, Number(b.id))).returning();
      if (!row) return fail("Webhook not found", 404);
      return json(row);
    }
    case "deleteWebhook": {
      await db.delete(webhookEndpoints).where(eq(webhookEndpoints.id, Number(b.id)));
      audit({ action: "delete", entity: "webhook", entityId: String(b.id), ip });
      return json({ ok: true });
    }
    case "testWebhook": {
      await fireWebhooks("*", { ping: true, at: new Date().toISOString() });
      const [row] = await db.select().from(webhookEndpoints).where(eq(webhookEndpoints.id, Number(b.id))).limit(1);
      return json({ ok: true, lastStatus: row?.lastStatus ?? null });
    }
    default:
      return fail(`Unknown action "${String(b.action)}"`);
  }
}
