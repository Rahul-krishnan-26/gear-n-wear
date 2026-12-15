import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { bulkEnquiries, bulkOrders, jobWorkOrders, productionLogs, products, erpStockMovements } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import { enqueueNotification, fireWebhooks } from "./notifications";
import { formatPrice, gstRateForUnitPrice } from "./utils";

class OrderWorkflowError extends Error {
  override name = "OrderWorkflowError";
}

// ---------- Wholesale tier pricing (discount off retail by quantity) ----------
export const BULK_TIERS = [
  { min: 25, discountPct: 20, label: "25–49 pcs" },
  { min: 50, discountPct: 30, label: "50–99 pcs" },
  { min: 100, discountPct: 38, label: "100–249 pcs" },
  { min: 250, discountPct: 45, label: "250–499 pcs" },
  { min: 500, discountPct: 52, label: "500+ pcs" },
] as const;
export const BULK_MOQ = 25;

export function bulkDiscountPct(totalQty: number) {
  let pct = 0;
  for (const t of BULK_TIERS) if (totalQty >= t.min) pct = t.discountPct;
  return pct;
}

// ---------- Job work service rate card (₹ per piece, in paise) ----------
export const JOB_WORK_SERVICES: Record<string, { rateCents: number; desc: string; gstRate: number }> = {
  "Cut & Sew": { rateCents: 8500, desc: "Pattern, cutting & stitching on your fabric", gstRate: 0.05 },
  "Screen Printing": { rateCents: 3500, desc: "Up to 3 colours, front or back", gstRate: 0.05 },
  "Puff Print": { rateCents: 6500, desc: "3D puff / high-density print", gstRate: 0.05 },
  Embroidery: { rateCents: 5500, desc: "Up to 8,000 stitches per placement", gstRate: 0.05 },
  "Garment Dye": { rateCents: 4500, desc: "Pigment / enzyme wash dye", gstRate: 0.05 },
  "Full Package (CMT)": { rateCents: 16500, desc: "Fabric sourcing + cut-make-trim + pack", gstRate: 0.05 },
};
export const JOB_WORK_MOQ = 50;

/** Job work (manufacturing service) attracts 5% GST under SAC 9988 for textile job work. */
export const JOB_WORK_SAC = "9988";

export const JOB_STAGES = ["enquiry", "sampling", "approved", "cutting", "stitching", "printing", "finishing", "qc", "packed", "dispatched", "completed"] as const;
export const BULK_STATUSES = ["quote", "confirmed", "in_production", "ready", "dispatched", "delivered"] as const;

export function nextJobStage(stage: string) {
  const i = JOB_STAGES.indexOf(stage as (typeof JOB_STAGES)[number]);
  return i >= 0 && i < JOB_STAGES.length - 1 ? JOB_STAGES[i + 1] : null;
}

const gen = (prefix: string) => `${prefix}-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;

/** Price a bulk order from product retail prices with tier discount + GST + freight. */
export function priceBulk(items: Array<{ qty: number; unitCents: number }>, freightCents = 0, discountPctOverride?: number) {
  const qty = items.reduce((s, i) => s + i.qty, 0);
  const subtotalCents = items.reduce((s, i) => s + i.qty * i.unitCents, 0);
  const discountPct = discountPctOverride ?? bulkDiscountPct(qty);
  const discountCents = Math.round((subtotalCents * discountPct) / 100);
  const taxable = subtotalCents - discountCents;
  // Allocate discounts by line and determine the apparel slab per unit.
  let cumulative = 0;
  let previouslyAllocated = 0;
  const gstCents = items.reduce((sum, item) => {
    const line = item.qty * item.unitCents;
    cumulative += line;
    const allocated = subtotalCents ? Math.round(discountCents * cumulative / subtotalCents) : 0;
    const net = line - (allocated - previouslyAllocated);
    previouslyAllocated = allocated;
    return sum + (item.qty > 0 ? Math.round(net * gstRateForUnitPrice(net / item.qty)) : 0);
  }, 0);
  return { qty, subtotalCents, discountPct, discountCents, gstCents, freightCents, totalCents: taxable + gstCents + freightCents };
}

export function priceJobWork(service: string, quantity: number, rateOverride?: number) {
  const svc = JOB_WORK_SERVICES[service] ?? JOB_WORK_SERVICES["Cut & Sew"];
  const rate = rateOverride ?? svc.rateCents;
  const base = rate * quantity;
  const gstCents = Math.round(base * svc.gstRate);
  return { ratePerPieceCents: rate, baseCents: base, gstCents, totalCents: base + gstCents };
}

// ---------- Storefront enquiry intake ----------
export async function createEnquiry(input: {
  type: "bulk" | "jobwork";
  company: string; contactName: string; email: string; phone?: string; gstin?: string; country?: string; city?: string; state?: string;
  productType?: string; fabric?: string; quantity: number; sizesBreakup?: string; printing?: string; customerSupplies?: string;
  targetPriceCents?: number | null; deadline?: string; notes?: string;
}) {
  const enquiryNumber = gen(input.type === "jobwork" ? "JW-ENQ" : "BLK-ENQ");
  const [row] = await db.insert(bulkEnquiries).values({
    enquiryNumber, type: input.type, company: input.company, contactName: input.contactName, email: input.email.toLowerCase(),
    phone: input.phone ?? "", country: input.country ?? "India", gstin: (input.gstin ?? "").toUpperCase(), city: input.city ?? "", state: input.state ?? "",
    productType: input.productType ?? "Oversized Tee", fabric: input.fabric ?? "240gsm Combed Cotton", quantity: input.quantity,
    sizesBreakup: input.sizesBreakup ?? "", printing: input.printing ?? "Screen Print", customerSupplies: input.customerSupplies ?? "",
    targetPriceCents: input.targetPriceCents ?? null, deadline: input.deadline ?? "", notes: input.notes ?? "",
  }).returning();

  // Instant indicative estimate in the acknowledgement
  let estimate = "";
  if (row.country !== "India") {
    estimate = "We’ll review destination, freight and export terms before quoting.";
  } else if (input.type === "bulk") {
    const pct = bulkDiscountPct(input.quantity);
    estimate = `Indicative wholesale discount for ${input.quantity} pcs: ${pct}% off retail (subject to final quote).`;
  } else {
    const svc = input.printing && Object.hasOwn(JOB_WORK_SERVICES, input.printing) ? input.printing : "Cut & Sew";
    const p = priceJobWork(svc, input.quantity);
    estimate = `Indicative ${svc} rate: ${formatPrice(p.ratePerPieceCents)}/pc → approx ${formatPrice(p.totalCents)} incl. 5% GST for ${input.quantity} pcs.`;
  }
  await enqueueNotification({
    channel: "email",
    recipient: row.email,
    template: "b2b_update",
    payload: { subject: `Enquiry received · ${enquiryNumber}`, body: `Hi ${row.contactName},\n\nThanks for your ${input.type === "jobwork" ? "job work" : "bulk / wholesale"} enquiry (${enquiryNumber}) for ${row.quantity} × ${row.productType}.\n\n${estimate}\n\nOur team will review your request and follow up with a quote.\n\n— GEAR N WEAR B2B Desk` },
  }).catch(() => {});
  await enqueueNotification({
    channel: "email",
    recipient: process.env.ADMIN_ALERT_EMAIL || "",
    template: "b2b_update",
    payload: { subject: `New ${input.type} enquiry · ${enquiryNumber}`, body: `New ${input.type.toUpperCase()} enquiry ${enquiryNumber}\n\n${row.company} (${row.contactName}, ${row.email}, ${row.phone})\n${row.quantity} × ${row.productType} · ${row.fabric} · ${row.printing}\nDestination: ${row.city}, ${row.state}, ${row.country}\nDeadline: ${row.deadline || "—"} · Target: ${row.targetPriceCents ? formatPrice(row.targetPriceCents) : "—"}\n${row.customerSupplies ? `Client supplies: ${row.customerSupplies}\n` : ""}Notes: ${row.notes || "—"}\n\nOpen Admin → B2B to quote.` },
  }).catch(() => {});
  await fireWebhooks("b2b.enquiry", { enquiryNumber, type: input.type, company: row.company, quantity: row.quantity }).catch(() => {});
  return { row, estimate };
}

// ---------- Convert enquiry → bulk order / job work ----------
export async function convertEnquiryToBulkOrder(enquiryId: number, picks: Array<{ slug: string; qty: number }>) {
  if (!picks?.length || picks.length > 50 || picks.some((p) => !p || typeof p.slug !== "string" || !p.slug ||
      !Number.isSafeInteger(p.qty) || p.qty < 1 || p.qty > 100_000)) throw new OrderWorkflowError("Select a valid catalog product and quantity for every line.");
  if (picks.reduce((sum, p) => sum + p.qty, 0) < BULK_MOQ) throw new OrderWorkflowError(`A bulk quote needs at least ${BULK_MOQ} pieces.`);
  return db.transaction(async (tx) => {
    const [e] = await tx.select().from(bulkEnquiries).where(eq(bulkEnquiries.id, enquiryId)).for("update").limit(1);
    if (!e || e.type !== "bulk") throw new OrderWorkflowError("Bulk enquiry not found");
    if (e.country !== "India") throw new OrderWorkflowError("Review freight and tax before quoting an international enquiry. Record the manual quote on the enquiry.");
    const [existing] = await tx.select().from(bulkOrders).where(eq(bulkOrders.enquiryId, e.id)).limit(1);
    if (existing) return existing;
    const catalog = await tx.select().from(products).where(inArray(products.slug, picks.map((p) => p.slug)));
    const items = picks.map((p) => {
      const prod = catalog.find((x) => x.slug === p.slug);
      if (!prod) throw new OrderWorkflowError(`Catalog product no longer available: ${p.slug}`);
      return { productId: prod.id, slug: prod.slug, name: prod.name, qty: p.qty, unitCents: prod.priceCents, sizes: e.sizesBreakup };
    });
    const pr = priceBulk(items);
    if (pr.totalCents > 2_147_483_647) throw new OrderWorkflowError("This quote exceeds the supported order value.");
    const [bo] = await tx.insert(bulkOrders).values({
      bulkNumber: gen("BLK"), enquiryId: e.id, company: e.company, contactName: e.contactName, email: e.email, phone: e.phone, gstin: e.gstin,
      state: e.state, items, subtotalCents: pr.subtotalCents, discountPct: pr.discountPct, discountCents: pr.discountCents,
      gstCents: pr.gstCents, freightCents: 0, totalCents: pr.totalCents, status: "quote", expectedDate: e.deadline, notes: e.notes,
    }).returning();
    await tx.update(bulkEnquiries).set({ status: "quoted", quotedUnitCents: Math.round((pr.subtotalCents - pr.discountCents) / pr.qty), quotedTotalCents: pr.totalCents, updatedAt: new Date() }).where(eq(bulkEnquiries.id, e.id));
    await tx.insert(productionLogs).values({ refType: "bulk", refId: bo.id, refNumber: bo.bulkNumber, toStage: "quote", qty: pr.qty, note: `Quote created from ${e.enquiryNumber}` });
    return bo;
  });
}

export async function convertEnquiryToJobWork(enquiryId: number, service?: string) {
  return db.transaction(async (tx) => {
    const [e] = await tx.select().from(bulkEnquiries).where(eq(bulkEnquiries.id, enquiryId)).for("update").limit(1);
    if (!e || e.type !== "jobwork") throw new OrderWorkflowError("Job work enquiry not found");
    if (e.country !== "India") throw new OrderWorkflowError("Review freight and tax before quoting an international enquiry. Record the manual quote on the enquiry.");
    const [existing] = await tx.select().from(jobWorkOrders).where(eq(jobWorkOrders.enquiryId, e.id)).limit(1);
    if (existing) return existing;
    const svc = service && Object.hasOwn(JOB_WORK_SERVICES, service) ? service : Object.hasOwn(JOB_WORK_SERVICES, e.printing) ? e.printing : "Cut & Sew";
    const p = priceJobWork(svc, e.quantity);
    if (p.totalCents > 2_147_483_647) throw new OrderWorkflowError("This job exceeds the supported order value.");
    const [jw] = await tx.insert(jobWorkOrders).values({
      jobNumber: gen("JW"), enquiryId: e.id, clientCompany: e.company, contactName: e.contactName, email: e.email, phone: e.phone, gstin: e.gstin,
      service: svc, garment: e.productType, quantity: e.quantity, ratePerPieceCents: p.ratePerPieceCents, materialSource: e.customerSupplies ? "client" : "ours",
      materialNotes: e.customerSupplies, gstCents: p.gstCents, totalCents: p.totalCents, stage: "enquiry", dueDate: e.deadline, notes: e.notes,
    }).returning();
    await tx.update(bulkEnquiries).set({ status: "quoted", quotedUnitCents: p.ratePerPieceCents, quotedTotalCents: p.totalCents, updatedAt: new Date() }).where(eq(bulkEnquiries.id, e.id));
    await tx.insert(productionLogs).values({ refType: "jobwork", refId: jw.id, refNumber: jw.jobNumber, toStage: "enquiry", qty: e.quantity, note: `Job card created from ${e.enquiryNumber}` });
    return jw;
  });
}

// ---------- Stage transitions ----------
export async function advanceJobWork(id: number, toStage: string, opts: { qty?: number; note?: string; rejectedQty?: number } = {}) {
  const result = await db.transaction(async (tx) => {
    const [job] = await tx.select().from(jobWorkOrders).where(eq(jobWorkOrders.id, id)).for("update").limit(1);
    if (!job) throw new OrderWorkflowError("Job work order not found");
    if (job.stage === toStage) return { job, row: job, changed: false };
    const canCancel = !["dispatched", "completed", "cancelled"].includes(job.stage);
    if (toStage !== nextJobStage(job.stage) && !(canCancel && toStage === "cancelled")) throw new OrderWorkflowError("Move to the next production stage first.");
    const qty = opts.qty ?? 0;
    if (!Number.isSafeInteger(qty) || qty < 0 || qty > job.quantity) throw new OrderWorkflowError("Produced quantity must fit the job quantity.");
    const producedQty = ["finishing", "qc", "packed", "completed"].includes(toStage) ? Math.max(job.producedQty, qty) : job.producedQty;
    const rejectedQty = opts.rejectedQty ?? job.rejectedQty;
    if (!Number.isSafeInteger(rejectedQty) || rejectedQty < 0 || rejectedQty > producedQty) throw new OrderWorkflowError("Rejected quantity cannot exceed produced quantity.");
    const [row] = await tx.update(jobWorkOrders).set({
      stage: toStage, updatedAt: new Date(), producedQty, rejectedQty,
      ...(toStage === "cutting" && !job.startDate ? { startDate: new Date().toISOString().slice(0, 10) } : {}),
    }).where(eq(jobWorkOrders.id, id)).returning();
    await tx.insert(productionLogs).values({ refType: "jobwork", refId: id, refNumber: job.jobNumber, fromStage: job.stage, toStage, qty, note: opts.note ?? "" });
    if (["dispatched", "completed"].includes(toStage)) {
      await enqueueNotification({ channel: "email", recipient: job.email, template: "b2b_update", payload: { subject: `Job ${job.jobNumber} · ${toStage}`, body: `Hi ${job.contactName},\n\nYour job ${job.jobNumber} is ${toStage}.\n\n— GEAR N WEAR` } }, tx);
    }
    return { job, row, changed: true };
  });
  if (result.changed) await fireWebhooks("jobwork.stage", { jobNumber: result.job.jobNumber, from: result.job.stage, to: toStage }).catch(() => {});
  return result.row;
}

export async function setBulkStatus(id: number, status: string, note = "") {
  const result = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(bulkOrders).where(eq(bulkOrders.id, id)).for("update").limit(1);
    if (!order) throw new OrderWorkflowError("Bulk order not found");
    if (order.status === status) return { order, row: order, changed: false };
    const index = BULK_STATUSES.findIndex((step) => step === order.status);
    const canCancel = !["dispatched", "delivered", "cancelled"].includes(order.status);
    if (!(index >= 0 && (status === BULK_STATUSES[index + 1] || (index === 1 && status === "ready"))) && !(canCancel && status === "cancelled")) {
      throw new OrderWorkflowError("Select the next status. Dispatched orders cannot be reopened.");
    }

    const patch: Partial<typeof bulkOrders.$inferInsert> = { status, updatedAt: new Date() };
    if (status === "dispatched") {
      const quantities = new Map<string, number>();
      for (const item of order.items) quantities.set(item.slug, (quantities.get(item.slug) ?? 0) + item.qty);
      if (!quantities.size) throw new OrderWorkflowError("Add at least one line item before dispatch.");
      const rows = await tx.select().from(products).where(inArray(products.slug, [...quantities.keys()])).orderBy(products.id).for("update");
      if (rows.length !== quantities.size) throw new OrderWorkflowError("A product on this order is no longer in the catalog.");
      for (const product of rows) {
        const qty = quantities.get(product.slug)!;
        if (!Number.isSafeInteger(qty) || qty < 1 || product.stock < qty) throw new OrderWorkflowError(`Not enough stock for ${product.name} (available: ${product.stock}).`);
        const next = product.stock - qty;
        await tx.update(products).set({ stock: next }).where(eq(products.id, product.id));
        await tx.insert(erpStockMovements).values({ productId: product.id, productSlug: product.slug, productName: product.name, type: "bulk_dispatch", delta: -qty, balanceAfter: next, reference: order.bulkNumber, warehouseCode: "MUM-MAIN", note: `Wholesale dispatch to ${order.company}` });
      }
      if (!order.invoiceNumber && process.env.STORE_GSTIN && process.env.STORE_LEGAL_NAME && process.env.STORE_BILLING_ADDRESS) {
        const d = new Date();
        const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
        patch.invoiceNumber = `GW/B2B/${y}-${String(y + 1).slice(-2)}/${String(order.id).padStart(4, "0")}`;
      }
    }
    const [row] = await tx.update(bulkOrders).set(patch).where(eq(bulkOrders.id, id)).returning();
    await tx.insert(productionLogs).values({ refType: "bulk", refId: id, refNumber: order.bulkNumber, fromStage: order.status, toStage: status, qty: order.items.reduce((sum, item) => sum + item.qty, 0), note });
    if (["confirmed", "dispatched", "delivered"].includes(status)) {
      await enqueueNotification({ channel: "email", recipient: order.email, template: "b2b_update", payload: { subject: `Bulk order ${order.bulkNumber} · ${status}`, body: `Hi ${order.contactName},\n\nYour bulk order ${order.bulkNumber} is now ${status.replace(/_/g, " ")}.\n\n— GEAR N WEAR` } }, tx);
    }
    return { order, row, changed: true };
  });
  if (result.changed) await fireWebhooks("bulk.status", { bulkNumber: result.order.bulkNumber, from: result.order.status, to: status }).catch(() => {});
  return result.row;
}
