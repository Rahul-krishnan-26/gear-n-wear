import { db } from "@/db";
import { invoices, orders, payments } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { enforceRateLimit, fail } from "@/lib/http";
import { formatPrice } from "@/lib/utils";

export const dynamic = "force-dynamic";

const SELLER = {
  name: process.env.STORE_LEGAL_NAME || "GEAR N WEAR",
  address: process.env.STORE_BILLING_ADDRESS || "",
  gstin: process.env.STORE_GSTIN || "",
};
const documentLabel = process.env.STORE_LEGAL_NAME && SELLER.address && SELLER.gstin ? "Tax invoice" : "Order summary";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** GET /api/orders/invoice?orderNumber=GNW-…&email=…  → printable GST tax invoice (HTML; use browser Print → PDF). */
export async function GET(req: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(req, "invoice", 30, 60_000);
  if (limited) return limited;

  const url = new URL(req.url);
  const orderNumber = url.searchParams.get("orderNumber")?.trim().toUpperCase() ?? "";
  const email = url.searchParams.get("email")?.trim().toLowerCase() ?? "";
  const wantsJson = url.searchParams.get("format") === "json";

  const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
  if (!order) return fail("Order not found for these details", 404);
  if (order.email.toLowerCase() !== email && !(await isAdminAuthenticated())) return fail("Order not found for these details", 404);
  const [payment] = await db.select().from(payments).where(eq(payments.orderId, order.id)).limit(1);
  if (payment?.gateway === "razorpay" && payment.status !== "captured") return fail("Order document is available after payment confirmation.", 409);
  const [inv] = await db.select().from(invoices).where(eq(invoices.orderId, order.id)).limit(1);
  if (!inv) return fail("Invoice not yet generated for this order", 404);

  if (wantsJson) return Response.json({ invoice: inv, seller: SELLER, order, documentLabel }, { headers: { "Cache-Control": "private, no-store" } });

  const intra = inv.igstCents === 0;
  const rows = inv.lines
    .map(
      (l, i) => `<tr>
        <td>${i + 1}</td><td>${esc(l.description)}</td><td>${esc(l.hsn)}</td><td class="r">${l.qty}</td>
        <td class="r">${formatPrice(l.unitCents)}</td><td class="r">${formatPrice(l.taxableCents)}</td>
        <td class="r">${Math.round(l.gstRate * 100)}%</td><td class="r">${formatPrice(l.gstCents)}</td></tr>`
    )
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${documentLabel} ${esc(inv.invoiceNumber)}</title>
<style>
  body{font-family:Inter,Arial,sans-serif;color:#1a1414;margin:0;padding:32px;font-size:13px}
  .wrap{max-width:820px;margin:0 auto;border:1px solid #e5e5e5;border-radius:16px;padding:32px}
  h1{font-size:22px;margin:0;letter-spacing:-.5px} .muted{color:#666} .r{text-align:right}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:24px 0}
  table{width:100%;border-collapse:collapse;margin-top:16px} th,td{padding:8px 6px;border-bottom:1px solid #eee;vertical-align:top}
  th{background:#faf7f5;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.08em}
  .totals td{border:none;padding:4px 6px} .totals .grand td{font-weight:700;font-size:15px;border-top:2px solid #1a1414;padding-top:8px}
  .badge{display:inline-block;background:#d1322f;color:#fff;padding:4px 10px;border-radius:999px;font-weight:700;font-size:11px}
  .print{position:fixed;top:16px;right:16px;background:#1a1414;color:#fff;border:0;border-radius:999px;padding:10px 18px;font-weight:700;cursor:pointer}
  @media print{.print{display:none}body{padding:0}.wrap{border:0}}
</style></head><body>
<button class="print" onclick="window.print()">Print / Save as PDF</button>
<div class="wrap">
  <div style="display:flex;justify-content:space-between;align-items:flex-start">
    <div><img src="/logo.png" alt="GEAR n WEAR" style="height:52px;width:auto;margin-bottom:6px;display:block"><div class="muted">${esc(SELLER.name)}<br>${esc(SELLER.address)}${SELLER.gstin ? `<br>GSTIN ${esc(SELLER.gstin)}` : ""}</div></div>
    <div class="r"><span class="badge">${documentLabel}</span><div style="margin-top:10px;font-size:16px;font-weight:700">${esc(inv.invoiceNumber)}</div>
      <div class="muted">Date: ${new Date(inv.issuedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}<br>Order: ${esc(order.orderNumber)}<br>Place of supply: ${esc(inv.placeOfSupply)}</div></div>
  </div>
  <div class="grid">
    <div><div class="muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.08em">Bill to / Ship to</div><strong>${esc(inv.customerName)}</strong><br>${esc(inv.billingAddress)}<br>${esc(inv.customerEmail)}</div>
    <div><div class="muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.08em">Payment</div>${esc(order.shippingMethod)}<br>Status: ${esc(order.status.replace(/_/g, " "))}${order.promoCode ? `<br>Promo: ${esc(order.promoCode)}` : ""}</div>
  </div>
  <table><thead><tr><th>#</th><th>Description</th><th>HSN</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Taxable</th><th class="r">GST</th><th class="r">GST Amt</th></tr></thead><tbody>${rows}</tbody></table>
  <table class="totals" style="width:360px;margin-left:auto">
    <tr><td>Taxable value</td><td class="r">${formatPrice(inv.taxableCents)}</td></tr>
    ${intra ? `<tr><td>CGST</td><td class="r">${formatPrice(inv.cgstCents)}</td></tr><tr><td>SGST</td><td class="r">${formatPrice(inv.sgstCents)}</td></tr>` : `<tr><td>IGST</td><td class="r">${formatPrice(inv.igstCents)}</td></tr>`}
    <tr><td>Shipping &amp; handling</td><td class="r">${inv.shippingCents ? formatPrice(inv.shippingCents) : "Free"}</td></tr>
    <tr class="grand"><td>Grand total</td><td class="r">${formatPrice(inv.totalCents)}</td></tr>
  </table>
  <p class="muted" style="margin-top:28px;font-size:11px">Order details are available on the tracking page.</p>
</div></body></html>`;

  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
}
