import { db } from "@/db";
import {
  products,
  orders,
  payments,
  reviews,
  subscribers,
  promoCodes,
  wishlistItems,
  uploadedImages,
  crmCustomers,
  crmTasks,
  erpSuppliers,
  erpWarehouses,
  erpPurchaseOrders,
  erpStockMovements,
  erpExpenses,
  bulkEnquiries,
  bulkOrders,
  jobWorkOrders,
  productionLogs,
  caseStudies,
} from "@/db/schema";
import { and, eq, inArray, notExists, sql } from "drizzle-orm";
import { getAdminData } from "@/lib/admin-data";
import { adminAllowed } from "@/lib/admin-auth";
import { parseNavigation } from "@/lib/navigation";
import { saveStoreSettings } from "@/lib/store-settings";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/http";
import { transitionOrder, cancelOrder, notifyWaitlist, handleLowStock, REORDER_POINT } from "@/lib/order-service";
import { fireWebhooks } from "@/lib/notifications";
import { saveCompanyProfile } from "@/lib/company-profile";
import { advanceJobWork, convertEnquiryToBulkOrder, convertEnquiryToJobWork, priceBulk, priceJobWork, setBulkStatus, JOB_WORK_SERVICES, JOB_STAGES, BULK_STATUSES } from "@/lib/b2b-service";
import { DEFAULT_PRODUCT_IMAGE, ORDER_STATUSES, PROMO_TYPES, type OrderItem } from "@/components/admin/types";

export const dynamic = "force-dynamic";

type Body = Record<string, unknown>;
type Result = { error: string } | { values: Record<string, unknown> };

// ---------- helpers ----------
function fail(error: string, status = 400) {
  return Response.json({ error }, { status });
}

function dbError(e: unknown) {
  const err = e as { message?: string; code?: string; detail?: string; cause?: { code?: string; detail?: string; message?: string } };
  const code = err?.cause?.code ?? err?.code;
  const detail = err?.cause?.detail ?? err?.detail;
  if (code === "23505") return fail(detail ? `Already exists — ${detail.replace(/^Key /, "")}` : "That value already exists", 409);
  if (code === "23503") return fail("Linked record not found — check the selected product", 400);
  if (code === "22003" || code === "22P02") return fail("One of the numbers is invalid or too large", 400);
  if (code === "23502") return fail("A required field is missing", 400);
  if (err instanceof Error && err.name === "OrderWorkflowError") return fail(err.message, 409);
  console.error("[admin api] database error:", e);
  return fail("The update could not be saved. Check the database connection and retry.", 500);
}

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const num = (v: unknown, fallback = 0) => {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const strList = (v: unknown): string[] =>
  (Array.isArray(v) ? v : text(v).split(/[\n,]+/)).map((x) => text(x)).filter(Boolean);
const has = (b: Body, k: string) => Object.prototype.hasOwnProperty.call(b, k) && b[k] !== undefined;
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const idList = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0))] : [];

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 100) || `product-${Date.now()}`
  );
}

async function uniqueSlug(base: string, excludeId?: number) {
  const root = slugify(base);
  for (let i = 1; i < 500; i++) {
    const candidate = i === 1 ? root : `${root}-${i}`;
    const [row] = await db.select({ id: products.id }).from(products).where(eq(products.slug, candidate)).limit(1);
    if (!row || row.id === excludeId) return candidate;
  }
  return `${root}-${Date.now()}`;
}

async function readBody(req: Request): Promise<Body | null> {
  try {
    const b = await req.json();
    return b && typeof b === "object" && !Array.isArray(b) ? (b as Body) : null;
  } catch {
    return null;
  }
}

// ---------- validators ----------
function productValues(b: Body, partial: boolean): Result {
  const v: Record<string, unknown> = {};
  const need = (k: string) => !partial || has(b, k);
  if (need("name")) {
    const name = text(b.name);
    if (!name) return { error: "Product name is required" };
    v.name = name.slice(0, 160);
  }
  if (has(b, "tagline")) v.tagline = text(b.tagline).slice(0, 200) || null;
  if (need("description")) v.description = text(b.description);
  if (need("priceCents")) {
    const p = num(b.priceCents, -1);
    if (p <= 0) return { error: "Price must be greater than ₹0" };
    if (p > 10_000_000) return { error: "Price is too large" };
    v.priceCents = p;
  }
  if (has(b, "compareAtCents")) {
    const c = num(b.compareAtCents, 0);
    v.compareAtCents = c > 0 ? c : null;
  }
  if (need("category")) v.category = text(b.category).slice(0, 80) || "Oversized";
  if (need("collection")) v.collection = text(b.collection).slice(0, 80) || "New Drops";
  if (need("colors")) {
    const c = strList(b.colors);
    v.colors = c.length ? c : ["Washed Black"];
  }
  if (need("sizes")) {
    const s = strList(b.sizes);
    v.sizes = s.length ? s : ["S", "M", "L"];
  }
  if (need("images")) {
    const im = strList(b.images).filter((u) => /^https?:\/\//i.test(u) || u.startsWith("/"));
    v.images = im.length ? im : [DEFAULT_PRODUCT_IMAGE];
  }
  if (has(b, "rating")) {
    const r = Number(b.rating);
    if (!Number.isFinite(r) || r < 0 || r > 5) return { error: "Rating must be between 0 and 5" };
    v.rating = r.toFixed(2);
  }
  if (has(b, "reviewCount")) v.reviewCount = Math.max(0, num(b.reviewCount));
  if (has(b, "badge")) v.badge = text(b.badge).slice(0, 40) || null;
  if (has(b, "featured")) v.featured = Boolean(b.featured);
  if (need("stock")) {
    const s = num(b.stock, partial ? 0 : 50);
    if (s < 0) return { error: "Stock can't be negative" };
    v.stock = s;
  }
  if (has(b, "views")) v.views = Math.max(0, num(b.views));
  return { values: v };
}

function orderItems(v: unknown): OrderItem[] | null {
  let arr: unknown = v;
  if (typeof v === "string") {
    try {
      arr = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(arr)) return null;
  const out: OrderItem[] = [];
  for (const raw of arr) {
    if (!raw || typeof raw !== "object") return null;
    const it = raw as Record<string, unknown>;
    const slug = text(it.slug);
    const name = text(it.name) || slug;
    if (!slug && !name) continue;
    out.push({
      slug,
      name,
      size: text(it.size) || "M",
      color: text(it.color) || "Washed Black",
      qty: Math.max(1, num(it.qty, 1)),
      priceCents: Math.max(0, num(it.priceCents, 0)),
      image: text(it.image),
    });
  }
  return out;
}

function orderValues(b: Body, partial: boolean): Result {
  const v: Record<string, unknown> = {};
  const need = (k: string) => !partial || has(b, k);
  if (need("email")) {
    const e = text(b.email).toLowerCase();
    if (!isEmail(e)) return { error: "A valid customer email is required" };
    v.email = e.slice(0, 160);
  }
  if (need("fullName")) {
    const n = text(b.fullName);
    if (!n) return { error: "Customer name is required" };
    v.fullName = n.slice(0, 120);
  }
  if (need("addressLine")) v.addressLine = text(b.addressLine).slice(0, 400);
  if (need("city")) v.city = text(b.city).slice(0, 140);
  if (need("zip")) v.zip = text(b.zip).slice(0, 20);
  if (need("country")) v.country = text(b.country).slice(0, 80) || "India";
  if (need("shippingMethod")) v.shippingMethod = text(b.shippingMethod).slice(0, 40) || "Standard";
  for (const k of ["subtotalCents", "shippingCents", "taxCents", "discountCents", "totalCents"]) {
    if (need(k)) {
      const n = num(b[k], 0);
      if (n < 0) return { error: "Amounts can't be negative" };
      v[k] = n;
    }
  }
  if (has(b, "promoCode")) v.promoCode = text(b.promoCode).toUpperCase().slice(0, 40) || null;
  if (need("status")) {
    const s = text(b.status) || "confirmed";
    if (!(ORDER_STATUSES as readonly string[]).includes(s)) return { error: `Invalid status "${s}"` };
    v.status = s;
  }
  if (need("items")) {
    const items = orderItems(b.items ?? []);
    if (!items) return { error: "Order items are invalid" };
    if (!partial && items.length === 0) return { error: "Add at least one item to the order" };
    v.items = items;
  }
  return { values: v };
}

function reviewValues(b: Body, partial: boolean): Result {
  const v: Record<string, unknown> = {};
  const need = (k: string) => !partial || has(b, k);
  if (need("productId")) {
    const pid = num(b.productId, 0);
    if (pid <= 0) return { error: "Choose a product for this review" };
    v.productId = pid;
  }
  if (need("author")) {
    const a = text(b.author);
    if (!a) return { error: "Reviewer name is required" };
    v.author = a.slice(0, 80);
  }
  if (need("rating")) {
    const r = num(b.rating, 5);
    if (r < 1 || r > 5) return { error: "Rating must be 1–5 stars" };
    v.rating = r;
  }
  if (need("title")) {
    const t = text(b.title);
    if (!t) return { error: "Review title is required" };
    v.title = t.slice(0, 160);
  }
  if (need("body")) {
    const x = text(b.body);
    if (!x) return { error: "Review text is required" };
    v.body = x.slice(0, 2000);
  }
  if (has(b, "verified")) v.verified = Boolean(b.verified);
  if (has(b, "helpful")) v.helpful = Math.max(0, num(b.helpful, 0));
  return { values: v };
}

function promoValues(b: Body, partial: boolean): Result {
  const v: Record<string, unknown> = {};
  const need = (k: string) => !partial || has(b, k);
  if (need("code")) {
    const c = text(b.code).toUpperCase().replace(/\s+/g, "");
    if (!/^[A-Z0-9_-]{3,40}$/.test(c)) return { error: "Code must be 3–40 characters (letters, numbers, - or _)" };
    v.code = c;
  }
  const kindRaw = has(b, "promoType") ? b.promoType : has(b, "discountType") ? b.discountType : undefined;
  if (!partial || kindRaw !== undefined) {
    const k = text(kindRaw) || "percent";
    if (!(PROMO_TYPES as readonly string[]).includes(k)) return { error: "Promo type must be percent, fixed or freeship" };
    v.type = k;
  }
  if (need("value")) {
    const val = Math.max(0, num(b.value, 0));
    const k = v.type as string | undefined;
    if (k === "percent" && (val < 1 || val > 100)) return { error: "Percent discount must be between 1 and 100" };
    if (k === "fixed" && val <= 0) return { error: "Fixed discount must be greater than ₹0" };
    v.value = k === "freeship" ? 0 : val;
  }
  if (need("minSubtotalCents")) v.minSubtotalCents = Math.max(0, num(b.minSubtotalCents, 0));
  if (has(b, "maxUses")) {
    const m = num(b.maxUses, 0);
    v.maxUses = m > 0 ? m : null;
  }
  if (has(b, "active")) v.active = Boolean(b.active);
  if (has(b, "uses")) v.uses = Math.max(0, num(b.uses, 0));
  return { values: v };
}

function subscriberValues(b: Body, partial: boolean): Result {
  const v: Record<string, unknown> = {};
  if (!partial || has(b, "email")) {
    const e = text(b.email).toLowerCase();
    if (!isEmail(e)) return { error: "Enter a valid email address" };
    v.email = e.slice(0, 160);
  }
  if (!partial || has(b, "source")) v.source = text(b.source).slice(0, 40) || "admin";
  return { values: v };
}

// ---------- READ ----------
export async function GET() {
  if (!(await adminAllowed())) return Response.json({ error: "Log in to the Super Admin first." }, { status: 401 });
  try {
    return Response.json(await getAdminData(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return dbError(e);
  }
}

// ---------- CREATE ----------
export async function POST(req: Request) {
  if (!(await adminAllowed())) return Response.json({ error: "Log in to the Super Admin first." }, { status: 401 });
  const b = await readBody(req);
  if (!b) return fail("Invalid request body");
  const type = text(b.type);
  audit({ action: "create", entity: type || "unknown", summary: text(b.name) || text(b.code) || text(b.email) || text(b.title) || text(b.poNumber) || "", ip: clientIp(req) });
  try {
    switch (type) {
      case "product": {
        const r = productValues(b, false);
        if ("error" in r) return fail(r.error);
        const slug = await uniqueSlug(text(b.slug) || text(b.name));
        const [row] = await db
          .insert(products)
          .values({ ...r.values, slug } as unknown as typeof products.$inferInsert)
          .returning();
        return Response.json(row, { status: 201 });
      }
      case "order": {
        const r = orderValues(b, false);
        if ("error" in r) return fail(r.error);
        const orderNumber = text(b.orderNumber).toUpperCase() || `GNW-${Math.floor(100000 + Math.random() * 900000)}`;
        const [row] = await db
          .insert(orders)
          .values({ ...r.values, orderNumber } as unknown as typeof orders.$inferInsert)
          .returning();
        if (b.deductStock) {
          for (const it of (r.values.items as OrderItem[]) ?? []) {
            await db
              .update(products)
              .set({ stock: sql`GREATEST(${products.stock} - ${it.qty}, 0)` })
              .where(eq(products.slug, it.slug));
          }
        }
        return Response.json(row, { status: 201 });
      }
      case "review": {
        const r = reviewValues(b, false);
        if ("error" in r) return fail(r.error);
        const pid = r.values.productId as number;
        const [p] = await db.select({ id: products.id }).from(products).where(eq(products.id, pid)).limit(1);
        if (!p) return fail("The selected product no longer exists");
        const [row] = await db.insert(reviews).values(r.values as unknown as typeof reviews.$inferInsert).returning();
        await db.update(products).set({ reviewCount: sql`${products.reviewCount} + 1` }).where(eq(products.id, pid));
        return Response.json(row, { status: 201 });
      }
      case "promo": {
        const r = promoValues(b, false);
        if ("error" in r) return fail(r.error);
        const [row] = await db
          .insert(promoCodes)
          .values({ active: true, ...r.values } as unknown as typeof promoCodes.$inferInsert)
          .returning();
        return Response.json(row, { status: 201 });
      }
      case "subscriber": {
        const r = subscriberValues(b, false);
        if ("error" in r) return fail(r.error);
        const [row] = await db
          .insert(subscribers)
          .values(r.values as unknown as typeof subscribers.$inferInsert)
          .returning();
        return Response.json(row, { status: 201 });
      }
      case "crmCustomer": {
        const email = text(b.email).toLowerCase();
        if (!isEmail(email)) return fail("Valid customer email is required");
        const fullName = text(b.fullName).slice(0, 120);
        const phone = text(b.phone).slice(0, 40);
        const instagram = text(b.instagram).replace(/^@+/, "").slice(0, 80);
        const segment = text(b.segment).slice(0, 40) || "Regular";
        const tags = strList(b.tags).slice(0, 20);
        const notes = text(b.notes).slice(0, 4000);
        const [row] = await db
          .insert(crmCustomers)
          .values({ email, fullName, phone, instagram, segment, tags, notes })
          .onConflictDoUpdate({
            target: crmCustomers.email,
            set: { fullName, phone, instagram, segment, tags, notes, updatedAt: new Date() },
          })
          .returning();
        return Response.json(row, { status: 201 });
      }
      case "crmTask": {
        const customerEmail = text(b.customerEmail).toLowerCase();
        if (!isEmail(customerEmail)) return fail("Valid customer email is required");
        const title = text(b.title).slice(0, 200);
        if (!title) return fail("Task title is required");
        const dueDate = text(b.dueDate).slice(0, 40);
        const priority = ["low", "normal", "high"].includes(text(b.priority)) ? text(b.priority) : "normal";
        const [row] = await db
          .insert(crmTasks)
          .values({ customerEmail, title, dueDate, priority, done: false })
          .returning();
        return Response.json(row, { status: 201 });
      }
      case "erpSupplier": {
        const name = text(b.name).slice(0, 160);
        if (!name) return fail("Supplier name is required");
        const [row] = await db
          .insert(erpSuppliers)
          .values({
            name,
            contactName: text(b.contactName).slice(0, 120),
            email: text(b.email).slice(0, 160),
            phone: text(b.phone).slice(0, 40),
            location: text(b.location).slice(0, 120),
            specialty: text(b.specialty).slice(0, 160) || "240gsm Heavyweight Blanks",
            leadTimeDays: Math.max(1, num(b.leadTimeDays, 14)),
            paymentTerms: text(b.paymentTerms).slice(0, 60) || "Net 30",
            rating: Math.min(5, Math.max(1, num(b.rating, 5))),
            status: ["active", "on_hold", "archived"].includes(text(b.status)) ? text(b.status) : "active",
            notes: text(b.notes).slice(0, 3000),
          })
          .returning();
        return Response.json(row, { status: 201 });
      }
      case "erpWarehouse": {
        const code = text(b.code).toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32);
        const name = text(b.name).slice(0, 140);
        if (!code || !name) return fail("Warehouse code and name are required");
        const [row] = await db
          .insert(erpWarehouses)
          .values({
            code,
            name,
            city: text(b.city).slice(0, 100),
            address: text(b.address).slice(0, 240),
            manager: text(b.manager).slice(0, 120),
            capacityUnits: Math.max(100, num(b.capacityUnits, 5000)),
            active: b.active !== false,
          })
          .returning();
        return Response.json(row, { status: 201 });
      }
      case "erpPurchaseOrder": {
        const supplierId = num(b.supplierId, 0) || null;
        let supplierName = text(b.supplierName).slice(0, 160);
        if (supplierId && !supplierName) {
          const [sup] = await db.select().from(erpSuppliers).where(eq(erpSuppliers.id, supplierId)).limit(1);
          supplierName = sup?.name ?? "Supplier";
        }
        if (!supplierName) return fail("Choose a supplier for this Purchase Order");
        const rawItems = Array.isArray(b.items) ? b.items : [];
        if (rawItems.length === 0) return fail("Add at least one line item to the Purchase Order");
        const items = rawItems.map((it: Record<string, unknown>) => ({
          productId: num(it.productId, 0),
          slug: text(it.slug),
          name: text(it.name) || text(it.slug),
          qty: Math.max(1, num(it.qty, 1)),
          unitCostCents: Math.max(0, num(it.unitCostCents, 1400)),
        }));
        const totalCents = items.reduce((s, it) => s + it.qty * it.unitCostCents, 0);
        const poNumber = text(b.poNumber).toUpperCase() || `PO-${Math.floor(1000 + Math.random() * 9000)}`;
        const status = ["draft", "ordered", "in_transit", "cancelled"].includes(text(b.status))
          ? text(b.status)
          : "ordered";
        const [row] = await db
          .insert(erpPurchaseOrders)
          .values({
            poNumber,
            supplierId,
            supplierName,
            warehouseCode: text(b.warehouseCode).toUpperCase() || "MUM-MAIN",
            status,
            expectedDate: text(b.expectedDate).slice(0, 40),
            totalCents,
            notes: text(b.notes).slice(0, 3000),
            items,
            receivedAt: null,
          })
          .returning();
        return Response.json(row, { status: 201 });
      }
      case "erpStockMovement": {
        const productId = num(b.productId, 0);
        const delta = num(b.delta, 0);
        if (productId <= 0) return fail("Select a product");
        if (delta === 0) return fail("Quantity delta cannot be zero");
        const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
        if (!prod) return fail("Product not found", 404);
        const nextStock = Math.max(0, prod.stock + delta);
        await db.update(products).set({ stock: nextStock }).where(eq(products.id, prod.id));
        const [row] = await db
          .insert(erpStockMovements)
          .values({
            productId: prod.id,
            productSlug: prod.slug,
            productName: prod.name,
            type: text(b.movementType) || "manual_adjustment",
            delta: nextStock - prod.stock,
            balanceAfter: nextStock,
            reference: text(b.reference).slice(0, 80) || "ADJ-MANUAL",
            warehouseCode: text(b.warehouseCode).toUpperCase() || "MUM-MAIN",
            note: text(b.note).slice(0, 1000),
          })
          .returning();
        return Response.json(row, { status: 201 });
      }
      case "b2bEnquiryToBulk": {
        const bo = await convertEnquiryToBulkOrder(num(b.enquiryId, 0), Array.isArray(b.items) ? (b.items as Array<{ slug: string; qty: number }>) : []);
        return Response.json(bo, { status: 201 });
      }
      case "b2bEnquiryToJobWork": {
        const jw = await convertEnquiryToJobWork(num(b.enquiryId, 0), text(b.service) || undefined);
        return Response.json(jw, { status: 201 });
      }
      case "bulkOrder": {
        const company = text(b.company).slice(0, 160);
        const contactName = text(b.contactName).slice(0, 120);
        const email = text(b.email).toLowerCase();
        if (!company || !contactName || !isEmail(email)) return fail("Company, contact and valid email are required");
        const rawItems = Array.isArray(b.items) ? (b.items as Array<Record<string, unknown>>) : [];
        if (!rawItems.length) return fail("Add at least one line item");
        const allP = await db.select().from(products);
        const items = rawItems.map((it) => {
          const prod = allP.find((p) => p.slug === text(it.slug));
          if (!prod) throw new Error("Select an existing product for every bulk order line.");
          return { productId: prod.id, slug: prod.slug, name: prod.name, qty: Math.max(1, num(it.qty, 1)), unitCents: has(it, "unitCents") ? Math.max(0, num(it.unitCents, prod.priceCents)) : prod.priceCents, sizes: text(it.sizes) };
        });
        const pr = priceBulk(items, Math.max(0, num(b.freightCents, 0)), has(b, "discountPct") ? Math.min(90, Math.max(0, num(b.discountPct, 0))) : undefined);
        const [row] = await db.insert(bulkOrders).values({
          bulkNumber: `BLK-${Math.floor(1000 + Math.random() * 9000)}`, company, contactName, email, phone: text(b.phone).slice(0, 40), gstin: text(b.gstin).toUpperCase().slice(0, 20),
          billingAddress: text(b.billingAddress).slice(0, 500), shippingAddress: text(b.shippingAddress).slice(0, 500), state: text(b.state) || "Maharashtra",
          items, subtotalCents: pr.subtotalCents, discountPct: pr.discountPct, discountCents: pr.discountCents, gstCents: pr.gstCents, freightCents: pr.freightCents, totalCents: pr.totalCents,
          advancePct: Math.min(100, Math.max(0, num(b.advancePct, 50))), paymentTerms: text(b.paymentTerms) || "50% advance, 50% before dispatch",
          status: text(b.status) === "confirmed" ? "confirmed" : "quote", expectedDate: text(b.expectedDate), notes: text(b.notes).slice(0, 3000),
        }).returning();
        await db.insert(productionLogs).values({ refType: "bulk", refId: row.id, refNumber: row.bulkNumber, toStage: row.status, qty: pr.qty, note: "Created in admin" });
        return Response.json(row, { status: 201 });
      }
      case "jobWork": {
        const clientCompany = text(b.clientCompany).slice(0, 160);
        const contactName = text(b.contactName).slice(0, 120);
        const email = text(b.email).toLowerCase();
        if (!clientCompany || !contactName || !isEmail(email)) return fail("Client, contact and valid email are required");
        const service = JOB_WORK_SERVICES[text(b.service)] ? text(b.service) : "Cut & Sew";
        const quantity = Math.max(1, num(b.quantity, 100));
        const pr = priceJobWork(service, quantity, has(b, "ratePerPieceCents") ? Math.max(0, num(b.ratePerPieceCents, 0)) : undefined);
        const [row] = await db.insert(jobWorkOrders).values({
          jobNumber: `JW-${Math.floor(1000 + Math.random() * 9000)}`, clientCompany, contactName, email, phone: text(b.phone).slice(0, 40), gstin: text(b.gstin).toUpperCase().slice(0, 20),
          service, garment: text(b.garment) || "Oversized Tee", quantity, ratePerPieceCents: pr.ratePerPieceCents, materialSource: text(b.materialSource) === "ours" ? "ours" : "client",
          materialReceived: Boolean(b.materialReceived), materialNotes: text(b.materialNotes).slice(0, 2000), gstCents: pr.gstCents, totalCents: pr.totalCents,
          advancePaidCents: Math.max(0, num(b.advancePaidCents, 0)), stage: "enquiry",
          assignedTo: text(b.assignedTo).slice(0, 120), startDate: text(b.startDate), dueDate: text(b.dueDate), notes: text(b.notes).slice(0, 3000),
        }).returning();
        await db.insert(productionLogs).values({ refType: "jobwork", refId: row.id, refNumber: row.jobNumber, toStage: row.stage, qty: quantity, note: "Job card created in admin" });
        return Response.json(row, { status: 201 });
      }
      case "caseStudy": {
        const client = text(b.client).slice(0, 160);
        const headline = text(b.headline).slice(0, 200);
        if (!client || !headline) return fail("Client and headline are required");
        const slug = text(b.slug) ? slugify(text(b.slug)) : slugify(`${client}-${headline}`.slice(0, 80));
        let uniqueSlug = slug;
        for (let i = 2; i < 200; i++) {
          const [dup] = await db.select({ id: caseStudies.id }).from(caseStudies).where(eq(caseStudies.slug, uniqueSlug)).limit(1);
          if (!dup) break;
          uniqueSlug = `${slug}-${i}`;
        }
        const [row] = await db.insert(caseStudies).values({
          slug: uniqueSlug, client, headline,
          industry: text(b.industry).slice(0, 80) || "D2C Brand",
          service: text(b.service).slice(0, 80) || "Full Package (CMT)",
          quantity: Math.max(0, num(b.quantity, 0)),
          year: text(b.year).slice(0, 10) || String(new Date().getFullYear()),
          summary: text(b.summary).slice(0, 3000),
          metricLabel: text(b.metricLabel).slice(0, 80), metricValue: text(b.metricValue).slice(0, 40),
          quote: text(b.quote).slice(0, 1000), quoteAuthor: text(b.quoteAuthor).slice(0, 120),
          image: text(b.image).slice(0, 600), tags: strList(b.tags).slice(0, 10),
          featured: Boolean(b.featured), published: b.published !== false,
        }).returning();
        return Response.json(row, { status: 201 });
      }
      case "erpExpense": {
        const title = text(b.title).slice(0, 180);
        const amountCents = num(b.amountCents, 0);
        if (!title) return fail("Expense title is required");
        if (amountCents <= 0) return fail("Amount must be greater than ₹0");
        const [row] = await db
          .insert(erpExpenses)
          .values({
            title,
            category: text(b.category).slice(0, 60) || "Operations",
            vendor: text(b.vendor).slice(0, 140),
            amountCents,
            reference: text(b.reference).slice(0, 80),
            expenseDate: text(b.expenseDate).slice(0, 40) || new Date().toISOString().slice(0, 10),
            status: ["paid", "pending", "scheduled"].includes(text(b.status)) ? text(b.status) : "paid",
            notes: text(b.notes).slice(0, 2000),
          })
          .returning();
        return Response.json(row, { status: 201 });
      }
      default:
        return fail(`Unknown type "${type}"`);
    }
  } catch (e) {
    return dbError(e);
  }
}

// ---------- UPDATE ----------
export async function PATCH(req: Request) {
  if (!(await adminAllowed())) return Response.json({ error: "Log in to the Super Admin first." }, { status: 401 });
  const b = await readBody(req);
  if (!b) return fail("Invalid request body");
  const type = text(b.type);
  try {
    if (type === "companyProfile") {
      const saved = await saveCompanyProfile(b as Record<string, never>);
      audit({ action: "update", entity: "company_profile", summary: "Company profile updated", ip: clientIp(req) });
      return Response.json(saved);
    }

    if (type === "settings") {
      const navigation = has(b, "navigation") ? parseNavigation(b.navigation) : undefined;
      if (navigation === null) return fail("Enter up to 12 links with a label and a store path such as /shop.");
      if (has(b, "heroTitle") && (typeof b.heroTitle !== "string" || !b.heroTitle.trim() || b.heroTitle.trim().length > 48)) {
        return fail("Enter a homepage headline between 1 and 48 characters.");
      }
      if (has(b, "heroAccent") && (typeof b.heroAccent !== "string" || b.heroAccent.trim().length > 48)) {
        return fail("The headline second line can be at most 48 characters.");
      }
      if (has(b, "heroIntro") && (typeof b.heroIntro !== "string" || b.heroIntro.trim().length > 240)) {
        return fail("The homepage intro can be at most 240 characters.");
      }
      const saved = await saveStoreSettings({
        ...(navigation === undefined ? {} : { navigation }),
        ...(has(b, "announcementText") ? { announcementText: text(b.announcementText) } : {}),
        ...(has(b, "heroBadge") ? { heroBadge: text(b.heroBadge) } : {}),
        ...(has(b, "heroTitle") ? { heroTitle: text(b.heroTitle) } : {}),
        ...(has(b, "heroAccent") ? { heroAccent: text(b.heroAccent) } : {}),
        ...(has(b, "heroIntro") ? { heroIntro: text(b.heroIntro) } : {}),
        ...(has(b, "freeShippingCents") ? { freeShippingCents: num(b.freeShippingCents, 7500) } : {}),
        ...(has(b, "flashBannerText") ? { flashBannerText: text(b.flashBannerText) } : {}),
        ...(has(b, "flashBannerActive") ? { flashBannerActive: Boolean(b.flashBannerActive) } : {}),
      });
      return Response.json(saved);
    }

    if (type === "crmCustomer") {
      const email = text(b.email).toLowerCase();
      if (!isEmail(email)) return fail("Valid customer email is required");
      const [existing] = await db.select().from(crmCustomers).where(eq(crmCustomers.email, email)).limit(1);
      const fullName = has(b, "fullName") ? text(b.fullName).slice(0, 120) : (existing?.fullName ?? "");
      const phone = has(b, "phone") ? text(b.phone).slice(0, 40) : (existing?.phone ?? "");
      const instagram = has(b, "instagram") ? text(b.instagram).replace(/^@+/, "").slice(0, 80) : (existing?.instagram ?? "");
      const segment = has(b, "segment") ? text(b.segment).slice(0, 40) || "Regular" : (existing?.segment ?? "Regular");
      const tags = has(b, "tags") ? strList(b.tags).slice(0, 20) : (existing?.tags ?? []);
      const notes = has(b, "notes") ? text(b.notes).slice(0, 4000) : (existing?.notes ?? "");
      const [row] = await db
        .insert(crmCustomers)
        .values({ email, fullName, phone, instagram, segment, tags, notes })
        .onConflictDoUpdate({
          target: crmCustomers.email,
          set: { fullName, phone, instagram, segment, tags, notes, updatedAt: new Date() },
        })
        .returning();
      return Response.json(row);
    }

    if (type === "orderStatusBulk") {
      const ids = idList(b.ids);
      const status = text(b.status);
      if (!ids.length) return fail("Select at least one order");
      if (!(ORDER_STATUSES as readonly string[]).includes(status)) return fail("Invalid status");
      let updated = 0;
      const errors: string[] = [];
      for (const oid of ids) {
        const r = await transitionOrder(oid, status, { actor: "admin", force: Boolean(b.force) });
        if (r.ok) updated++;
        else errors.push(`#${oid}: ${r.error}`);
      }
      audit({ action: "bulk", entity: "order", summary: `Bulk status → ${status} (${updated}/${ids.length})`, ip: clientIp(req) });
      return Response.json({ ok: true, updated, errors });
    }

    const id = num(b.id, 0);
    if (id <= 0) return fail("Missing record id");

    switch (type) {
      case "productStock": {
        const delta = num(b.delta, 0);
        const [before] = await db.select().from(products).where(eq(products.id, id)).limit(1);
        if (!before) return fail("Product not found", 404);
        const [row] = await db
          .update(products)
          .set({ stock: sql`GREATEST(${products.stock} + ${delta}, 0)` })
          .where(eq(products.id, id))
          .returning();
        await db.insert(erpStockMovements).values({ productId: row.id, productSlug: row.slug, productName: row.name, type: "manual_adjustment", delta: row.stock - before.stock, balanceAfter: row.stock, reference: "ADMIN-QUICK", warehouseCode: "MUM-MAIN", note: "Quick stock adjust from admin" });
        if (before.stock <= 0 && row.stock > 0) notifyWaitlist(row.slug).catch(() => {});
        if (row.stock < REORDER_POINT && before.stock >= REORDER_POINT) handleLowStock([{ id: row.id, slug: row.slug, name: row.name, stock: row.stock }]).catch(() => {});
        audit({ action: "update", entity: "product", entityId: row.slug, summary: `Stock ${before.stock} → ${row.stock}`, ip: clientIp(req) });
        return Response.json(row);
      }
      case "product": {
        const [current] = await db.select().from(products).where(eq(products.id, id)).limit(1);
        if (!current) return fail("Product not found — it may have been deleted", 404);
        const r = productValues(b, true);
        if ("error" in r) return fail(r.error);
        const patch: Record<string, unknown> = { ...r.values };
        if (has(b, "slug") && text(b.slug)) patch.slug = await uniqueSlug(text(b.slug), id);
        if (Object.keys(patch).length === 0) return Response.json(current);
        const [row] = await db
          .update(products)
          .set(patch as unknown as Partial<typeof products.$inferInsert>)
          .where(eq(products.id, id))
          .returning();
        if (typeof patch.slug === "string" && patch.slug !== current.slug) {
          await db.update(wishlistItems).set({ productSlug: patch.slug }).where(eq(wishlistItems.productSlug, current.slug));
        }
        if (current.stock <= 0 && row.stock > 0) notifyWaitlist(row.slug).catch(() => {});
        audit({ action: "update", entity: "product", entityId: row.slug, summary: `Edited ${row.name}`, diff: patch, ip: clientIp(req) });
        return Response.json(row);
      }
      case "order":
      case "orderStatus": {
        const r = orderValues(b, true);
        if ("error" in r) return fail(r.error);
        if (Object.keys(r.values).length === 0) return fail("Nothing to update");
        const { status: nextStatus, ...rest } = r.values as Record<string, unknown> & { status?: string };
        let row: typeof orders.$inferSelect | undefined;
        if (Object.keys(rest).length) {
          const [payment] = await db.select({ gateway: payments.gateway }).from(payments).where(eq(payments.orderId, id)).limit(1);
          if (payment?.gateway === "razorpay") return fail("Online orders support fulfillment updates. Payment details are recorded by Razorpay.", 409);
          [row] = await db.update(orders).set(rest as Partial<typeof orders.$inferInsert>).where(eq(orders.id, id)).returning();
          if (!row) return fail("Order not found — it may have been deleted", 404);
        }
        if (nextStatus) {
          const t = await transitionOrder(id, nextStatus, { actor: "admin", note: text(b.note) || undefined, courier: text(b.courier) || undefined, awb: text(b.awb) || undefined, force: Boolean(b.force) });
          if (!t.ok) return fail(t.error, t.status);
          row = t.order;
        }
        if (!row) return fail("Order not found — it may have been deleted", 404);
        audit({ action: "update", entity: "order", entityId: row.orderNumber, summary: nextStatus ? `Status → ${nextStatus}` : "Order details edited", diff: rest, ip: clientIp(req) });
        return Response.json(row);
      }
      case "review": {
        const [current] = await db.select().from(reviews).where(eq(reviews.id, id)).limit(1);
        if (!current) return fail("Review not found — it may have been deleted", 404);
        const r = reviewValues(b, true);
        if ("error" in r) return fail(r.error);
        if (Object.keys(r.values).length === 0) return Response.json(current);
        const newPid = r.values.productId as number | undefined;
        if (newPid && newPid !== current.productId) {
          const [p] = await db.select({ id: products.id }).from(products).where(eq(products.id, newPid)).limit(1);
          if (!p) return fail("The selected product no longer exists");
        }
        const [row] = await db
          .update(reviews)
          .set(r.values as unknown as Partial<typeof reviews.$inferInsert>)
          .where(eq(reviews.id, id))
          .returning();
        if (newPid && newPid !== current.productId) {
          await db
            .update(products)
            .set({ reviewCount: sql`GREATEST(${products.reviewCount} - 1, 0)` })
            .where(eq(products.id, current.productId));
          await db.update(products).set({ reviewCount: sql`${products.reviewCount} + 1` }).where(eq(products.id, newPid));
        }
        return Response.json(row);
      }
      case "promo":
      case "promoToggle": {
        const r = promoValues(b, true);
        if ("error" in r) return fail(r.error);
        if (Object.keys(r.values).length === 0) return fail("Nothing to update");
        const [row] = await db
          .update(promoCodes)
          .set(r.values as unknown as Partial<typeof promoCodes.$inferInsert>)
          .where(eq(promoCodes.id, id))
          .returning();
        if (!row) return fail("Promo code not found — it may have been deleted", 404);
        return Response.json(row);
      }
      case "subscriber": {
        const r = subscriberValues(b, true);
        if ("error" in r) return fail(r.error);
        if (Object.keys(r.values).length === 0) return fail("Nothing to update");
        const [row] = await db
          .update(subscribers)
          .set(r.values as unknown as Partial<typeof subscribers.$inferInsert>)
          .where(eq(subscribers.id, id))
          .returning();
        if (!row) return fail("Subscriber not found — they may have been deleted", 404);
        return Response.json(row);
      }
      case "crmTask": {
        const patch: Record<string, unknown> = {};
        if (has(b, "done")) patch.done = Boolean(b.done);
        if (has(b, "title") && text(b.title)) patch.title = text(b.title).slice(0, 200);
        if (has(b, "dueDate")) patch.dueDate = text(b.dueDate).slice(0, 40);
        if (has(b, "priority") && ["low", "normal", "high"].includes(text(b.priority))) patch.priority = text(b.priority);
        const [row] = await db.update(crmTasks).set(patch).where(eq(crmTasks.id, id)).returning();
        if (!row) return fail("Task not found", 404);
        return Response.json(row);
      }
      case "erpSupplier": {
        const patch: Record<string, unknown> = {};
        if (has(b, "name") && text(b.name)) patch.name = text(b.name).slice(0, 160);
        if (has(b, "contactName")) patch.contactName = text(b.contactName).slice(0, 120);
        if (has(b, "email")) patch.email = text(b.email).slice(0, 160);
        if (has(b, "phone")) patch.phone = text(b.phone).slice(0, 40);
        if (has(b, "location")) patch.location = text(b.location).slice(0, 120);
        if (has(b, "specialty")) patch.specialty = text(b.specialty).slice(0, 160);
        if (has(b, "leadTimeDays")) patch.leadTimeDays = Math.max(1, num(b.leadTimeDays, 14));
        if (has(b, "paymentTerms")) patch.paymentTerms = text(b.paymentTerms).slice(0, 60);
        if (has(b, "rating")) patch.rating = Math.min(5, Math.max(1, num(b.rating, 5)));
        if (has(b, "status") && ["active", "on_hold", "archived"].includes(text(b.status))) patch.status = text(b.status);
        if (has(b, "notes")) patch.notes = text(b.notes).slice(0, 3000);
        const [row] = await db.update(erpSuppliers).set(patch).where(eq(erpSuppliers.id, id)).returning();
        if (!row) return fail("Supplier not found", 404);
        return Response.json(row);
      }
      case "erpWarehouse": {
        const patch: Record<string, unknown> = {};
        if (has(b, "code") && text(b.code)) patch.code = text(b.code).toUpperCase().slice(0, 32);
        if (has(b, "name") && text(b.name)) patch.name = text(b.name).slice(0, 140);
        if (has(b, "city")) patch.city = text(b.city).slice(0, 100);
        if (has(b, "address")) patch.address = text(b.address).slice(0, 240);
        if (has(b, "manager")) patch.manager = text(b.manager).slice(0, 120);
        if (has(b, "capacityUnits")) patch.capacityUnits = Math.max(100, num(b.capacityUnits, 5000));
        if (has(b, "active")) patch.active = Boolean(b.active);
        const [row] = await db.update(erpWarehouses).set(patch).where(eq(erpWarehouses.id, id)).returning();
        if (!row) return fail("Warehouse not found", 404);
        return Response.json(row);
      }
      case "receiveErpPo": {
        const result = await db.transaction(async (tx) => {
          const [po] = await tx.select().from(erpPurchaseOrders).where(eq(erpPurchaseOrders.id, id)).for("update").limit(1);
          if (!po) return { error: "Purchase Order not found", status: 404 } as const;
          if (po.status === "received") return { row: po, changed: false } as const;
          if (po.status === "cancelled") return { error: "Cannot receive a cancelled Purchase Order", status: 409 } as const;

          const quantities = new Map<string, number>();
          for (const it of po.items) quantities.set(it.slug, (quantities.get(it.slug) ?? 0) + it.qty);
          if (!quantities.size) return { error: "Add a valid product to the Purchase Order", status: 409 } as const;
          const catalog = await tx.select().from(products).where(inArray(products.slug, [...quantities.keys()])).orderBy(products.id).for("update");
          if (catalog.length !== quantities.size || [...quantities.values()].some((qty) => !Number.isSafeInteger(qty) || qty <= 0)) {
            return { error: "A Purchase Order line has a missing product or invalid quantity", status: 409 } as const;
          }
          for (const product of catalog) {
            const qty = quantities.get(product.slug)!;
            const nextStock = product.stock + qty;
            await tx.update(products).set({ stock: nextStock }).where(eq(products.id, product.id));
            await tx.insert(erpStockMovements).values({
              productId: product.id, productSlug: product.slug, productName: product.name,
              type: "restock_po", delta: qty, balanceAfter: nextStock, reference: po.poNumber,
              warehouseCode: po.warehouseCode, note: `Received from ${po.supplierName}`,
            });
          }
          const [row] = await tx.update(erpPurchaseOrders).set({ status: "received", receivedAt: new Date() }).where(eq(erpPurchaseOrders.id, id)).returning();
          if (po.totalCents > 0) {
            await tx.insert(erpExpenses).values({
              title: `Inventory Restock · ${po.poNumber}`, category: "COGS", vendor: po.supplierName,
              amountCents: po.totalCents, reference: po.poNumber, expenseDate: new Date().toISOString().slice(0, 10),
              status: "pending", notes: `Stock received at ${po.warehouseCode}. Confirm supplier payment separately.`,
            });
          }
          return { row, changed: true } as const;
        });
        if (result.error) return fail(result.error, result.status);
        if (result.changed) {
          const po = result.row;
          for (const slug of new Set(po.items.map((it) => it.slug))) notifyWaitlist(slug).catch(() => {});
          audit({ action: "receive", entity: "purchase_order", entityId: po.poNumber, summary: `Stock received from ${po.supplierName}`, ip: clientIp(req) });
          fireWebhooks("inventory.po_received", { poNumber: po.poNumber, supplier: po.supplierName, items: po.items }).catch(() => {});
        }
        return Response.json(result.row);
      }
      case "erpPurchaseOrder": {
        const patch: Record<string, unknown> = {};
        if (has(b, "supplierName") && text(b.supplierName)) patch.supplierName = text(b.supplierName).slice(0, 160);
        if (has(b, "warehouseCode") && text(b.warehouseCode)) patch.warehouseCode = text(b.warehouseCode).toUpperCase().slice(0, 32);
        if (has(b, "status") && ["draft", "ordered", "in_transit", "cancelled"].includes(text(b.status))) {
          patch.status = text(b.status);
        }
        if (has(b, "expectedDate")) patch.expectedDate = text(b.expectedDate).slice(0, 40);
        if (has(b, "notes")) patch.notes = text(b.notes).slice(0, 3000);
        if (has(b, "items") && Array.isArray(b.items)) {
          const items = b.items.map((it: Record<string, unknown>) => ({
            productId: num(it.productId, 0),
            slug: text(it.slug),
            name: text(it.name) || text(it.slug),
            qty: Math.max(1, num(it.qty, 1)),
            unitCostCents: Math.max(0, num(it.unitCostCents, 1400)),
          }));
          patch.items = items;
          patch.totalCents = items.reduce((s, it) => s + it.qty * it.unitCostCents, 0);
        }
        const [row] = await db.update(erpPurchaseOrders).set(patch).where(and(eq(erpPurchaseOrders.id, id), sql`${erpPurchaseOrders.status} <> 'received'`)).returning();
        if (!row) return fail("Received Purchase Orders cannot be edited. Use an inventory adjustment for corrections.", 409);
        return Response.json(row);
      }
      case "caseStudy": {
        const patch: Record<string, unknown> = {};
        for (const k of ["client", "industry", "service", "year", "headline", "summary", "metricLabel", "metricValue", "quote", "quoteAuthor", "image"] as const) {
          if (has(b, k)) patch[k] = text(b[k]).slice(0, k === "summary" || k === "quote" ? 3000 : 600);
        }
        if (has(b, "slug") && text(b.slug)) patch.slug = slugify(text(b.slug));
        if (has(b, "quantity")) patch.quantity = Math.max(0, num(b.quantity, 0));
        if (has(b, "tags")) patch.tags = strList(b.tags).slice(0, 10);
        if (has(b, "featured")) patch.featured = Boolean(b.featured);
        if (has(b, "published")) patch.published = Boolean(b.published);
        if (Object.keys(patch).length === 0) return fail("Nothing to update");
        const [row] = await db.update(caseStudies).set(patch).where(eq(caseStudies.id, id)).returning();
        if (!row) return fail("Case study not found", 404);
        return Response.json(row);
      }
      case "b2bEnquiry": {
        const patch: Record<string, unknown> = { updatedAt: new Date() };
        if (has(b, "status") && ["new", "contacted", "quoted", "won", "lost"].includes(text(b.status))) patch.status = text(b.status);
        if (has(b, "quotedUnitCents")) { const u = num(b.quotedUnitCents, 0); patch.quotedUnitCents = u || null; }
        if (has(b, "quotedTotalCents")) { const t = num(b.quotedTotalCents, 0); patch.quotedTotalCents = t || null; }
        if (has(b, "notes")) patch.notes = text(b.notes).slice(0, 3000);
        const [row] = await db.update(bulkEnquiries).set(patch).where(eq(bulkEnquiries.id, id)).returning();
        if (!row) return fail("Enquiry not found", 404);
        return Response.json(row);
      }
      case "bulkOrderStatus": {
        const status = text(b.status);
        if (!(BULK_STATUSES as readonly string[]).includes(status) && status !== "cancelled") return fail("Invalid bulk order status");
        const row = await setBulkStatus(id, status, text(b.note));
        audit({ action: "update", entity: "bulk_order", entityId: row.bulkNumber, summary: `Status → ${status}`, ip: clientIp(req) });
        return Response.json(row);
      }
      case "bulkOrder": {
        const patch: Record<string, unknown> = { updatedAt: new Date() };
        for (const k of ["company", "contactName", "phone", "gstin", "billingAddress", "shippingAddress", "state", "paymentTerms", "expectedDate", "notes", "invoiceNumber"] as const) {
          if (has(b, k)) patch[k] = text(b[k]).slice(0, k.endsWith("Address") || k === "notes" ? 3000 : 160);
        }
        if (has(b, "email") && isEmail(text(b.email))) patch.email = text(b.email).toLowerCase();
        if (has(b, "advancePaidCents")) patch.advancePaidCents = Math.max(0, num(b.advancePaidCents, 0));
        if (has(b, "balancePaidCents")) patch.balancePaidCents = Math.max(0, num(b.balancePaidCents, 0));
        if (has(b, "advancePct")) patch.advancePct = Math.min(100, Math.max(0, num(b.advancePct, 50)));
        if (has(b, "items") && Array.isArray(b.items)) {
          const allP = await db.select().from(products);
          const items = (b.items as Array<Record<string, unknown>>).map((it) => {
            const prod = allP.find((p) => p.slug === text(it.slug));
          if (!prod) throw new Error("Select an existing product for every bulk order line.");
            return { productId: prod.id, slug: prod.slug, name: prod.name, qty: Math.max(1, num(it.qty, 1)), unitCents: Math.max(0, num(it.unitCents, prod.priceCents)), sizes: text(it.sizes) };
          });
          const [cur] = await db.select().from(bulkOrders).where(eq(bulkOrders.id, id)).limit(1);
          const pr = priceBulk(items, has(b, "freightCents") ? Math.max(0, num(b.freightCents, 0)) : cur?.freightCents ?? 0, has(b, "discountPct") ? Math.min(90, Math.max(0, num(b.discountPct, 0))) : undefined);
          Object.assign(patch, { items, subtotalCents: pr.subtotalCents, discountPct: pr.discountPct, discountCents: pr.discountCents, gstCents: pr.gstCents, freightCents: pr.freightCents, totalCents: pr.totalCents });
        }
        const [row] = await db.update(bulkOrders).set(patch).where(eq(bulkOrders.id, id)).returning();
        if (!row) return fail("Bulk order not found", 404);
        return Response.json(row);
      }
      case "jobWorkStage": {
        const stage = text(b.stage);
        if (!(JOB_STAGES as readonly string[]).includes(stage) && stage !== "cancelled") return fail("Invalid job work stage");
        const row = await advanceJobWork(id, stage, { qty: has(b, "qty") ? num(b.qty, 0) : undefined, rejectedQty: has(b, "rejectedQty") ? num(b.rejectedQty, 0) : undefined, note: text(b.note) });
        audit({ action: "update", entity: "job_work", entityId: row.jobNumber, summary: `Stage → ${stage}`, ip: clientIp(req) });
        return Response.json(row);
      }
      case "jobWork": {
        const patch: Record<string, unknown> = { updatedAt: new Date() };
        for (const k of ["clientCompany", "contactName", "phone", "gstin", "garment", "materialNotes", "assignedTo", "startDate", "dueDate", "notes"] as const) {
          if (has(b, k)) patch[k] = text(b[k]).slice(0, k === "notes" || k === "materialNotes" ? 3000 : 160);
        }
        if (has(b, "email") && isEmail(text(b.email))) patch.email = text(b.email).toLowerCase();
        if (has(b, "materialSource")) patch.materialSource = text(b.materialSource) === "ours" ? "ours" : "client";
        if (has(b, "materialReceived")) patch.materialReceived = Boolean(b.materialReceived);
        if (has(b, "advancePaidCents")) patch.advancePaidCents = Math.max(0, num(b.advancePaidCents, 0));
        if (has(b, "producedQty")) patch.producedQty = Math.max(0, num(b.producedQty, 0));
        if (has(b, "rejectedQty")) patch.rejectedQty = Math.max(0, num(b.rejectedQty, 0));
        if (has(b, "service") || has(b, "quantity") || has(b, "ratePerPieceCents")) {
          const [cur] = await db.select().from(jobWorkOrders).where(eq(jobWorkOrders.id, id)).limit(1);
          if (!cur) return fail("Job work order not found", 404);
          const service = has(b, "service") && JOB_WORK_SERVICES[text(b.service)] ? text(b.service) : cur.service;
          const quantity = has(b, "quantity") ? Math.max(1, num(b.quantity, cur.quantity)) : cur.quantity;
          const pr = priceJobWork(service, quantity, has(b, "ratePerPieceCents") ? Math.max(0, num(b.ratePerPieceCents, 0)) : cur.ratePerPieceCents);
          Object.assign(patch, { service, quantity, ratePerPieceCents: pr.ratePerPieceCents, gstCents: pr.gstCents, totalCents: pr.totalCents });
        }
        const [row] = await db.update(jobWorkOrders).set(patch).where(eq(jobWorkOrders.id, id)).returning();
        if (!row) return fail("Job work order not found", 404);
        return Response.json(row);
      }
      case "erpExpense": {
        const patch: Record<string, unknown> = {};
        if (has(b, "title") && text(b.title)) patch.title = text(b.title).slice(0, 180);
        if (has(b, "category")) patch.category = text(b.category).slice(0, 60);
        if (has(b, "vendor")) patch.vendor = text(b.vendor).slice(0, 140);
        if (has(b, "amountCents")) patch.amountCents = Math.max(1, num(b.amountCents, 100));
        if (has(b, "reference")) patch.reference = text(b.reference).slice(0, 80);
        if (has(b, "expenseDate")) patch.expenseDate = text(b.expenseDate).slice(0, 40);
        if (has(b, "status") && ["paid", "pending", "scheduled"].includes(text(b.status))) patch.status = text(b.status);
        if (has(b, "notes")) patch.notes = text(b.notes).slice(0, 2000);
        const [row] = await db.update(erpExpenses).set(patch).where(eq(erpExpenses.id, id)).returning();
        if (!row) return fail("Expense not found", 404);
        return Response.json(row);
      }
      default:
        return fail(`Unknown type "${type}"`);
    }
  } catch (e) {
    return dbError(e);
  }
}

// ---------- DELETE (single id or bulk ids) ----------
export async function DELETE(req: Request) {
  if (!(await adminAllowed())) return Response.json({ error: "Log in to the Super Admin first." }, { status: 401 });
  const b = await readBody(req);
  if (!b) return fail("Invalid request body");
  const type = text(b.type);
  if (type !== "order") audit({ action: "delete", entity: type || "unknown", entityId: text(b.id) || (Array.isArray(b.ids) ? b.ids.join(",") : text(b.email)), ip: clientIp(req) });
  try {
    if (type === "customer") {
      const email = text(b.email).toLowerCase();
      if (!email) return fail("Missing customer email");
      const onlinePayment = db.select({ id: payments.id }).from(payments)
        .where(and(eq(payments.orderId, orders.id), eq(payments.gateway, "razorpay")));
      const o = await db.delete(orders)
        .where(and(sql`lower(${orders.email}) = ${email}`, notExists(onlinePayment)))
        .returning({ id: orders.id });
      const s = await db
        .delete(subscribers)
        .where(sql`lower(${subscribers.email}) = ${email}`)
        .returning({ id: subscribers.id });
      const c = await db
        .delete(crmCustomers)
        .where(sql`lower(${crmCustomers.email}) = ${email}`)
        .returning({ id: crmCustomers.id });
      const t = await db
        .delete(crmTasks)
        .where(sql`lower(${crmTasks.customerEmail}) = ${email}`)
        .returning({ id: crmTasks.id });
      return Response.json({ ok: true, deleted: o.length + s.length + c.length + t.length });
    }

    const ids = has(b, "ids") ? idList(b.ids) : num(b.id, 0) > 0 ? [num(b.id, 0)] : [];
    if (!ids.length) return fail("Nothing selected to delete");

    switch (type) {
      case "product": {
        const rows = await db
          .delete(products)
          .where(inArray(products.id, ids))
          .returning({ id: products.id, slug: products.slug });
        const slugs = rows.map((r) => r.slug);
        if (slugs.length) await db.delete(wishlistItems).where(inArray(wishlistItems.productSlug, slugs));
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "order": {
        const online = await db.select({ id: payments.id }).from(payments)
          .where(and(inArray(payments.orderId, ids), eq(payments.gateway, "razorpay"))).limit(1);
        if (online.length) return fail("Online orders retain their payment records and cannot be deleted here.", 409);
        for (const oid of ids) await cancelOrder(oid, { actor: "admin", reason: "Deleted by admin" }).catch(() => {});
        const rows = await db.delete(orders).where(inArray(orders.id, ids)).returning({ id: orders.id, orderNumber: orders.orderNumber });
        audit({ action: "delete", entity: "order", summary: rows.map((r) => r.orderNumber).join(", "), ip: clientIp(req) });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "review": {
        const rows = await db
          .delete(reviews)
          .where(inArray(reviews.id, ids))
          .returning({ id: reviews.id, productId: reviews.productId });
        const counts = new Map<number, number>();
        rows.forEach((r) => counts.set(r.productId, (counts.get(r.productId) ?? 0) + 1));
        for (const [pid, n] of counts) {
          await db
            .update(products)
            .set({ reviewCount: sql`GREATEST(${products.reviewCount} - ${n}, 0)` })
            .where(eq(products.id, pid));
        }
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "promo": {
        const rows = await db.delete(promoCodes).where(inArray(promoCodes.id, ids)).returning({ id: promoCodes.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "subscriber": {
        const rows = await db.delete(subscribers).where(inArray(subscribers.id, ids)).returning({ id: subscribers.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "wishlist": {
        const rows = await db
          .delete(wishlistItems)
          .where(inArray(wishlistItems.id, ids))
          .returning({ id: wishlistItems.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "media": {
        const rows = await db
          .delete(uploadedImages)
          .where(inArray(uploadedImages.id, ids))
          .returning({ id: uploadedImages.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "crmTask": {
        const rows = await db
          .delete(crmTasks)
          .where(inArray(crmTasks.id, ids))
          .returning({ id: crmTasks.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "erpSupplier": {
        const rows = await db.delete(erpSuppliers).where(inArray(erpSuppliers.id, ids)).returning({ id: erpSuppliers.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "erpWarehouse": {
        const rows = await db.delete(erpWarehouses).where(inArray(erpWarehouses.id, ids)).returning({ id: erpWarehouses.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "erpPurchaseOrder": {
        const rows = await db.delete(erpPurchaseOrders).where(inArray(erpPurchaseOrders.id, ids)).returning({ id: erpPurchaseOrders.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "erpStockMovement": {
        const rows = await db.delete(erpStockMovements).where(inArray(erpStockMovements.id, ids)).returning({ id: erpStockMovements.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "erpExpense": {
        const rows = await db.delete(erpExpenses).where(inArray(erpExpenses.id, ids)).returning({ id: erpExpenses.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "caseStudy": {
        const rows = await db.delete(caseStudies).where(inArray(caseStudies.id, ids)).returning({ id: caseStudies.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "b2bEnquiry": {
        const rows = await db.delete(bulkEnquiries).where(inArray(bulkEnquiries.id, ids)).returning({ id: bulkEnquiries.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "bulkOrder": {
        const rows = await db.delete(bulkOrders).where(inArray(bulkOrders.id, ids)).returning({ id: bulkOrders.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      case "jobWork": {
        const rows = await db.delete(jobWorkOrders).where(inArray(jobWorkOrders.id, ids)).returning({ id: jobWorkOrders.id });
        return Response.json({ ok: true, deleted: rows.length });
      }
      default:
        return fail(`Unknown type "${type}"`);
    }
  } catch (e) {
    return dbError(e);
  }
}
