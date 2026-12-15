import { db } from "@/db";
import { appMeta, notifications, webhookEndpoints } from "@/db/schema";
import { createHmac } from "node:crypto";
import { eq, sql, and, lt, inArray } from "drizzle-orm";
import { formatPrice } from "./utils";

type Tx = Pick<typeof db, "insert" | "select" | "update">;

export type NotificationTemplate =
  | "order_confirmed"
  | "order_packed"
  | "order_shipped"
  | "order_out_for_delivery"
  | "order_delivered"
  | "order_cancelled"
  | "low_stock"
  | "waitlist_restock"
  | "b2b_update"
  | "daily_digest"
  | "welcome";

const BRAND = "GEAR n WEAR";
const SUPPORT = "hello@gearandwear.in";

const GAS_URL_KEY = "google_script_url";
const GAS_SECRET_KEY = "google_script_secret";

function isGoogleScriptExecUrl(url: string) {
  return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url);
}

class EmailConfigurationError extends Error {}

function requireGoogleScript(config: { url: string; secret?: string }) {
  if (!isGoogleScriptExecUrl(config.url)) throw new EmailConfigurationError("Use the Google Apps Script deployment URL ending in /exec.");
  if (!config.secret?.trim()) throw new EmailConfigurationError("Set the same secret as EMAIL_SECRET in Apps Script and GOOGLE_SCRIPT_SECRET in Gear N Wear.");
}

export type GoogleScriptConfig = {
  url: string;
  secret: string;
  source: "env" | "admin" | "none";
};

export async function getGoogleScriptConfig(): Promise<GoogleScriptConfig> {
  const envUrl = (process.env.GOOGLE_SCRIPT_URL ?? "").trim();
  const envSecret = (process.env.GOOGLE_SCRIPT_SECRET ?? "").trim();
  if (envUrl) {
    return { url: envUrl, secret: envSecret, source: "env" };
  }
  try {
    const rows = await db
      .select()
      .from(appMeta)
      .where(inArray(appMeta.key, [GAS_URL_KEY, GAS_SECRET_KEY]));
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const dbUrl = (map.get(GAS_URL_KEY) ?? "").trim();
    const dbSecret = (map.get(GAS_SECRET_KEY) ?? "").trim();
    if (dbUrl) {
      return { url: dbUrl, secret: dbSecret, source: "admin" };
    }
  } catch {
    /* ignore db lookup errors when offline */
  }
  return { url: "", secret: "", source: "none" };
}

export async function saveGoogleScriptConfig(url: string, secret?: string): Promise<GoogleScriptConfig> {
  const cleanUrl = url.trim();
  if (cleanUrl) {
    const existing = await getGoogleScriptConfig();
    requireGoogleScript({ url: cleanUrl, secret: secret === undefined ? existing.secret : secret });
  }
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`INSERT INTO "app_meta" ("key", "value", "updated_at") VALUES (${GAS_URL_KEY}, ${cleanUrl}, now()) ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updated_at" = now()`
    );
    if (secret !== undefined || !cleanUrl) {
      await tx.execute(
        sql`INSERT INTO "app_meta" ("key", "value", "updated_at") VALUES (${GAS_SECRET_KEY}, ${cleanUrl ? (secret ?? "").trim() : ""}, now()) ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updated_at" = now()`
      );
    }
  });
  return getGoogleScriptConfig();
}

export async function getEmailProviderInfo(): Promise<{
  provider: "google-apps-script" | "resend" | "not configured";
  googleScriptUrl: string;
  googleScriptSource: "env" | "admin" | "none";
  googleScriptSecretSet: boolean;
  googleScriptReady: boolean;
}> {
  const gas = await getGoogleScriptConfig();
  if (gas.url) {
    return {
      provider: "google-apps-script",
      googleScriptUrl: gas.url,
      googleScriptSource: gas.source,
      googleScriptSecretSet: Boolean(gas.secret),
      googleScriptReady: isGoogleScriptExecUrl(gas.url) && Boolean(gas.secret),
    };
  }
  if (process.env.RESEND_API_KEY) {
    return {
      provider: "resend",
      googleScriptUrl: "",
      googleScriptSource: "none",
      googleScriptSecretSet: false,
    googleScriptReady: false,
    };
  }
  return {
    provider: "not configured",
    googleScriptUrl: "",
    googleScriptSource: "none",
    googleScriptSecretSet: false,
    googleScriptReady: false,
  };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));
}

/** Branded HTML email wrapper matching the GEAR n WEAR crimson/charcoal palette. */
export function renderHtmlEmail(subject: string, body: string): string {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 14px;line-height:1.6;color:#231f20;font-size:14px;">${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
  return `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#faf7f5;font-family:Inter,Arial,sans-serif;color:#1a1414;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid rgba(26,20,20,0.1);border-radius:16px;overflow:hidden;">
    <div style="background:#1a1414;padding:20px 28px;border-bottom:4px solid #d1322f;">
      <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">GEAR <span style="color:#fd3c39;">n</span> WEAR</div>
      <div style="font-size:10px;letter-spacing:0.2em;text-transform:uppercase;color:rgba(255,255,255,0.65);margin-top:4px;">Everyday Essential</div>
    </div>
    <div style="padding:28px;">
      <h2 style="margin:0 0 18px;font-size:18px;line-height:1.3;color:#1a1414;">${escapeHtml(subject)}</h2>
      ${paragraphs}
    </div>
    <div style="background:#faf7f5;padding:16px 28px;border-top:2px solid #8b1212;font-size:11px;color:#666;">
      <strong style="color:#1a1414;">${BRAND}</strong> · Everyday Essential<br>
      Questions? Reply to this email or reach us at <a href="mailto:${SUPPORT}" style="color:#d1322f;text-decoration:none;">${SUPPORT}</a>
    </div>
  </div>
</body>
</html>`;
}

export async function sendViaGoogleScript(
  config: { url: string; secret?: string },
  email: { to: string; subject: string; body: string }
): Promise<{ ok: boolean; remainingDailyQuota?: number }> {
  requireGoogleScript(config);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    let res = await fetch(config.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: config.secret || "",
        to: email.to,
        subject: email.subject || BRAND,
        body: email.body,
        htmlBody: renderHtmlEmail(email.subject || BRAND, email.body),
        fromName: BRAND,
        replyTo: SUPPORT,
      }),
      redirect: "manual",
      signal: ctrl.signal,
    });
    if (res.status === 302 || res.status === 303) {
      const location = res.headers.get("location");
      const next = location ? new URL(location, config.url) : null;
      if (!next || next.origin !== "https://script.googleusercontent.com") {
        throw new Error("Google Apps Script did not return its deployment response. Verify the web app permissions and /exec URL.");
      }
      res = await fetch(next, { method: "GET", redirect: "error", signal: ctrl.signal });
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error(`Google Apps Script access denied (HTTP ${res.status}). Verify deployment access and authorize MailApp.`);
    }
    let parsed: { ok?: boolean; error?: string; remainingDailyQuota?: number } | null;
    try {
      parsed = await res.json();
    } catch {
      throw new Error(`Google Apps Script returned an unexpected response (HTTP ${res.status}). Check that this is the deployed /exec URL, not an editor or sign-in page.`);
    }
    if (!res.ok || parsed?.ok !== true) {
      if (/missing|not configured/i.test(parsed?.error || "")) throw new Error("EMAIL_SECRET is missing in Apps Script. Set it in Script Properties and match it in Gear N Wear.");
      if (/unauthori[sz]ed|secret/i.test(parsed?.error || "")) throw new Error("Google Apps Script rejected the shared secret. Make sure both values match.");
      throw new Error(`Google Apps Script did not confirm delivery (HTTP ${res.status}). Check the Apps Script execution log.`);
    }
    return { ok: true, remainingDailyQuota: parsed?.remainingDailyQuota };
  } finally {
    clearTimeout(timer);
  }
}

export async function testGoogleScriptEmail(to: string): Promise<{ ok: boolean; remainingDailyQuota?: number }> {
  const gas = await getGoogleScriptConfig();
  if (!gas.url) throw new Error("Google Script URL is not configured");
  return sendViaGoogleScript(gas, {
    to: to.trim(),
    subject: `${BRAND} — Google Apps Script Email Test`,
    body: `Hi,\n\nThis is a test email from your ${BRAND} storefront confirming that Google Apps Script email integration is connected and working.\n\n— Team ${BRAND}\n${SUPPORT}`,
  });
}

/** Render a template into subject/body for a channel. Kept plain-text so it works for email, SMS and WhatsApp alike. */
export function renderTemplate(
  template: NotificationTemplate,
  channel: "email" | "sms" | "whatsapp",
  p: Record<string, unknown>
): { subject: string; body: string } {
  const name = String(p.name ?? "there").split(" ")[0];
  const on = String(p.orderNumber ?? "");
  const total = typeof p.totalCents === "number" ? formatPrice(p.totalCents) : "";
  const short = channel !== "email";

  switch (template) {
    case "order_confirmed":
      return short
        ? { subject: "", body: `${BRAND}: Hi ${name}, order ${on} confirmed (${total}). ${p.paymentMethod === "cod" ? "Pay on delivery." : "Payment received."} Track: ${p.trackUrl}` }
        : {
            subject: `Order ${on} confirmed — your tees are being packed 🧵`,
            body: `Hi ${name},\n\nThanks for shopping with ${BRAND}! Your order ${on} for ${total} is confirmed.\n\n${p.paymentMethod === "cod" ? `Please keep ${total} ready for the delivery partner (cash or UPI).` : "Your payment was received successfully."}\n\nItems:\n${String(p.itemsText ?? "")}\n\nDelivery to:\n${String(p.address ?? "")}\n\nYour order document ${p.invoiceNumber ? `(${p.invoiceNumber}) ` : ""}is available at ${p.invoiceUrl}.\n\nTrack your order any time: ${p.trackUrl}\n\n— Team ${BRAND}\n${SUPPORT}`,
          };
    case "order_packed":
      return { subject: `Order ${on} is packed`, body: short ? `${BRAND}: ${on} is packed and awaiting courier pickup. Track: ${p.trackUrl}` : `Hi ${name},\n\nGood news — order ${on} has been packed at our ${p.warehouse ?? "Mumbai"} fulfilment centre and is awaiting courier pickup.\n\nTrack: ${p.trackUrl}\n\n— ${BRAND}` };
    case "order_shipped":
      return { subject: `Order ${on} has shipped 🚚`, body: short ? `${BRAND}: ${on} shipped via ${p.courier ?? "Delhivery"}. AWB ${p.awb ?? "—"}. Track: ${p.trackUrl}` : `Hi ${name},\n\nOrder ${on} is on its way via ${p.courier ?? "Delhivery"} (AWB ${p.awb ?? "—"}). Expected delivery: ${p.eta ?? "3–6 business days"}.\n\nTrack: ${p.trackUrl}\n\n— ${BRAND}` };
    case "order_out_for_delivery":
      return { subject: `Order ${on} is out for delivery today`, body: `${BRAND}: Hi ${name}, ${on} is out for delivery today. ${p.paymentMethod === "cod" ? `Keep ${total} ready.` : ""} Track: ${p.trackUrl}` };
    case "order_delivered":
      return { subject: `Delivered! How does ${on} fit?`, body: short ? `${BRAND}: ${on} delivered. Love it? Leave a review & get ₹100 off: ${p.reviewUrl}` : `Hi ${name},\n\nOrder ${on} was delivered. We hope the fit hits different.\n\n15-day easy returns & exchanges with free reverse pickup if anything's off.\n\nLeave a review and get ₹100 off your next drop: ${p.reviewUrl}\n\n— ${BRAND}` };
    case "order_cancelled":
      return { subject: `Order ${on} cancelled`, body: short ? `${BRAND}: ${on} cancelled. ${p.refundCents ? `Refund of ${formatPrice(Number(p.refundCents))} in 5–7 working days.` : ""}` : `Hi ${name},\n\nOrder ${on} has been cancelled${p.reason ? ` (${p.reason})` : ""}.\n\n${p.refundCents ? `A refund of ${formatPrice(Number(p.refundCents))} will reach your original payment method in 5–7 working days.` : "No payment was collected for this order."}\n\n— ${BRAND}` };
    case "low_stock":
      return { subject: `⚠️ Low stock: ${p.productName} (${p.stock} left)`, body: `Inventory alert from ${BRAND} ERP:\n\n${p.productName} is down to ${p.stock} units at ${p.warehouse ?? "MUM-MAIN"} (reorder point ${p.reorderPoint ?? 20}).\n\nA draft Purchase Order ${p.poNumber ? `(${p.poNumber}) ` : ""}has been created for ${p.suggestedQty ?? 50} units from ${p.supplier ?? "your preferred supplier"}. Review it in Admin → ERP → Purchase Orders.` };
    case "waitlist_restock":
      return { subject: `${p.productName} is back in stock 🎉`, body: short ? `${BRAND}: ${p.productName} is back! Grab it before it sells out again: ${p.productUrl}` : `Hi,\n\nYou asked us to let you know — ${p.productName} is back in stock.\n\nShop now: ${p.productUrl}\n\n— ${BRAND}` };
    case "b2b_update":
      return { subject: String(p.subject ?? "GEAR N WEAR enquiry update"), body: String(p.body ?? "") };
    case "daily_digest":
      return { subject: `Daily digest — ${p.date}: ${formatPrice(Number(p.revenueCents ?? 0))} revenue, ${p.orderCount} orders`, body: String(p.body ?? "") };
    case "welcome":
      return { subject: `Welcome to ${BRAND}`, body: `Hi,\n\nYou’re signed up for ${BRAND} collection news and offers.\n\n— ${BRAND}` };
  }
}

/** Queue a notification. Safe to call inside a transaction by passing `tx`. */
export async function enqueueNotification(
  input: { channel: "email" | "sms" | "whatsapp"; recipient: string; template: NotificationTemplate; payload?: Record<string, unknown> },
  tx: Tx = db
) {
  const recipient = input.recipient.trim();
  if (!recipient) return null;
  const { subject, body } = renderTemplate(input.template, input.channel, input.payload ?? {});
  const [row] = await tx
    .insert(notifications)
    .values({ channel: input.channel, recipient, template: input.template, subject, body, payload: input.payload ?? {} })
    .returning();
  return row;
}

/** Queue email + SMS for an order event in one go. */
export async function notifyCustomer(
  template: NotificationTemplate,
  customer: { email: string; phone?: string | null; name: string },
  payload: Record<string, unknown>,
  tx: Tx = db
) {
  const p = { ...payload, name: customer.name };
  await enqueueNotification({ channel: "email", recipient: customer.email, template, payload: p }, tx);
  if (customer.phone) await enqueueNotification({ channel: "sms", recipient: customer.phone, template, payload: p }, tx);
}

/**
 * Deliver queued notifications.
 * Email priority: Google Apps Script Web App (`GOOGLE_SCRIPT_URL` or Admin Ops setting) -> Resend (`RESEND_API_KEY`) (otherwise leave queued).
 * SMS priority: MSG91 (`MSG91_AUTH_KEY`) (otherwise leave queued).
 */
async function deliver(n: typeof notifications.$inferSelect): Promise<void> {
  if (n.channel === "email") {
    const gas = await getGoogleScriptConfig();
    if (gas.url && gas.secret && isGoogleScriptExecUrl(gas.url)) {
      await sendViaGoogleScript(gas, {
        to: n.recipient,
        subject: n.subject || BRAND,
        body: n.body,
      });
      return;
    }

    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || "GEAR n WEAR <orders@gearandwear.in>",
          to: [n.recipient],
          subject: n.subject || BRAND,
          text: n.body,
          html: renderHtmlEmail(n.subject || BRAND, n.body),
        }),
      });
      if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return;
    }
  }

  const msg91Key = process.env.MSG91_AUTH_KEY;
  if (n.channel === "sms" && msg91Key) {
    const res = await fetch("https://control.msg91.com/api/v5/flow/", {
      method: "POST",
      headers: { authkey: msg91Key, "Content-Type": "application/json" },
      body: JSON.stringify({ sender: process.env.MSG91_SENDER || "GRWEAR", mobiles: `91${n.recipient.replace(/\D/g, "").slice(-10)}`, message: n.body }),
    });
    if (!res.ok) throw new Error(`MSG91 ${res.status}`);
    return;
  }

  throw new EmailConfigurationError(`No ${n.channel} delivery provider is configured.`);
}

export async function processNotificationQueue(limit = 25): Promise<{ sent: number; failed: number; waitingForSetup: number }> {
  const gas = await getGoogleScriptConfig();
  const channels: Array<"email" | "sms" | "whatsapp"> = [];
  if ((isGoogleScriptExecUrl(gas.url) && gas.secret) || process.env.RESEND_API_KEY) channels.push("email");
  if (process.env.MSG91_AUTH_KEY) channels.push("sms");
  const blocked = (["email", "sms", "whatsapp"] as const).filter((channel) => !channels.includes(channel));
  const [waiting] = await db.select({ n: sql<number>`count(*)::int` }).from(notifications)
    .where(and(eq(notifications.status, "queued"), inArray(notifications.channel, blocked)));
  const result = { sent: 0, failed: 0, waitingForSetup: waiting?.n ?? 0 };
  if (!channels.length) return result;

  const candidates = await db.select({ id: notifications.id }).from(notifications)
    .where(and(eq(notifications.status, "queued"), lt(notifications.attempts, 5), inArray(notifications.channel, channels)))
    .orderBy(notifications.id).limit(limit);

  for (const { id } of candidates) {
    const outcome = await db.transaction(async (tx) => {
      const [n] = await tx.select().from(notifications)
        .where(and(eq(notifications.id, id), eq(notifications.status, "queued"), lt(notifications.attempts, 5)))
        .for("update", { skipLocked: true }).limit(1);
      if (!n) return null;
      try {
        await deliver(n);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        const attempts = n.attempts + (e instanceof EmailConfigurationError ? 0 : 1);
        await tx.update(notifications).set({
          status: attempts >= 5 ? "failed" : "queued", attempts, lastError: msg.slice(0, 500),
        }).where(eq(notifications.id, n.id));
        return e instanceof EmailConfigurationError ? "waitingForSetup" as const : "failed" as const;
      }
      await tx.update(notifications).set({
        status: "sent", sentAt: new Date(), attempts: n.attempts + 1, lastError: "",
      }).where(eq(notifications.id, n.id));
      return "sent" as const;
    });
    if (outcome) result[outcome]++;
  }
  return result;
}

// ---------- Webhooks ----------
export async function fireWebhooks(event: string, data: Record<string, unknown>) {
  let endpoints: (typeof webhookEndpoints.$inferSelect)[] = [];
  try {
    endpoints = await db.select().from(webhookEndpoints).where(eq(webhookEndpoints.active, true));
  } catch {
    return;
  }
  const body = JSON.stringify({ event, data, sentAt: new Date().toISOString() });
  await Promise.all(
    endpoints
      .filter((w) => w.events.includes(event) || w.events.includes("*"))
      .map(async (w) => {
        try {
          const sig = w.secret ? createHmac("sha256", w.secret).update(body).digest("hex") : "";
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 5000);
          const res = await fetch(w.url, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-GW-Event": event, "X-GW-Signature": sig },
            body,
            signal: ctrl.signal,
          });
          clearTimeout(t);
          await db
            .update(webhookEndpoints)
            .set({ lastStatus: res.status, lastFiredAt: new Date(), failures: res.ok ? 0 : sql`${webhookEndpoints.failures} + 1` })
            .where(eq(webhookEndpoints.id, w.id));
        } catch {
          await db
            .update(webhookEndpoints)
            .set({ lastStatus: 0, lastFiredAt: new Date(), failures: sql`${webhookEndpoints.failures} + 1` })
            .where(eq(webhookEndpoints.id, w.id));
        }
      })
  );
}
