import { pgTable, serial, varchar, text, integer, boolean, timestamp, jsonb, numeric } from "drizzle-orm/pg-core";

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  tagline: varchar("tagline", { length: 200 }),
  description: text("description").notNull(),
  priceCents: integer("price_cents").notNull(),
  compareAtCents: integer("compare_at_cents"),
  category: varchar("category", { length: 80 }).notNull(),
  collection: varchar("collection", { length: 80 }).notNull(),
  colors: jsonb("colors").$type<string[]>().notNull().default([]),
  sizes: jsonb("sizes").$type<string[]>().notNull().default(["XS", "S", "M", "L", "XL"]),
  images: jsonb("images").$type<string[]>().notNull().default([]),
  rating: numeric("rating", { precision: 3, scale: 2 }).notNull().default("4.8"),
  reviewCount: integer("review_count").notNull().default(0),
  badge: varchar("badge", { length: 40 }),
  featured: boolean("featured").notNull().default(false),
  stock: integer("stock").notNull().default(50),
  views: integer("views").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const reviews = pgTable("reviews", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  author: varchar("author", { length: 80 }).notNull(),
  rating: integer("rating").notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  body: text("body").notNull(),
  verified: boolean("verified").notNull().default(true),
  helpful: integer("helpful").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  orderNumber: varchar("order_number", { length: 32 }).notNull().unique(),
  email: varchar("email", { length: 160 }).notNull(),
  fullName: varchar("full_name", { length: 120 }).notNull(),
  addressLine: varchar("address_line", { length: 400 }).notNull(),
  city: varchar("city", { length: 140 }).notNull(),
  zip: varchar("zip", { length: 20 }).notNull(),
  country: varchar("country", { length: 80 }).notNull(),
  shippingMethod: varchar("shipping_method", { length: 40 }).notNull(),
  subtotalCents: integer("subtotal_cents").notNull(),
  shippingCents: integer("shipping_cents").notNull(),
  taxCents: integer("tax_cents").notNull(),
  discountCents: integer("discount_cents").notNull().default(0),
  promoCode: varchar("promo_code", { length: 40 }),
  totalCents: integer("total_cents").notNull(),
  status: varchar("status", { length: 30 }).notNull().default("confirmed"),
  items: jsonb("items").$type<Array<{ slug: string; name: string; size: string; color: string; qty: number; priceCents: number; image: string }>>().notNull().default([]),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const promoCodes = pgTable("promo_codes", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  type: varchar("type", { length: 20 }).notNull(), // percent | fixed | freeship
  value: integer("value").notNull(), // percent (10 = 10%) or cents for fixed
  minSubtotalCents: integer("min_subtotal_cents").notNull().default(0),
  active: boolean("active").notNull().default(true),
  uses: integer("uses").notNull().default(0),
  maxUses: integer("max_uses"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const subscribers = pgTable("subscribers", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 160 }).notNull().unique(),
  source: varchar("source", { length: 40 }).notNull().default("footer"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const wishlistItems = pgTable("wishlist_items", {
  id: serial("id").primaryKey(),
  visitorId: varchar("visitor_id", { length: 64 }).notNull(),
  productSlug: varchar("product_slug", { length: 120 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const uploadedImages = pgTable("uploaded_images", {
  id: serial("id").primaryKey(),
  filename: varchar("filename", { length: 200 }).notNull(),
  mimeType: varchar("mime_type", { length: 80 }).notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  dataBase64: text("data_base64").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const crmCustomers = pgTable("crm_customers", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 160 }).notNull().unique(),
  fullName: varchar("full_name", { length: 120 }).notNull().default(""),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  instagram: varchar("instagram", { length: 80 }).notNull().default(""),
  segment: varchar("segment", { length: 40 }).notNull().default("Regular"), // VIP | Repeat | New | At Risk | Influencer | Regular
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const crmTasks = pgTable("crm_tasks", {
  id: serial("id").primaryKey(),
  customerEmail: varchar("customer_email", { length: 160 }).notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  dueDate: varchar("due_date", { length: 40 }).notNull().default(""),
  priority: varchar("priority", { length: 20 }).notNull().default("normal"), // low | normal | high
  done: boolean("done").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const erpSuppliers = pgTable("erp_suppliers", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  contactName: varchar("contact_name", { length: 120 }).notNull().default(""),
  email: varchar("email", { length: 160 }).notNull().default(""),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  location: varchar("location", { length: 120 }).notNull().default(""),
  specialty: varchar("specialty", { length: 160 }).notNull().default("240gsm Heavyweight Blanks"),
  leadTimeDays: integer("lead_time_days").notNull().default(14),
  paymentTerms: varchar("payment_terms", { length: 60 }).notNull().default("Net 30"),
  rating: integer("rating").notNull().default(5),
  status: varchar("status", { length: 30 }).notNull().default("active"), // active | on_hold | archived
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const erpWarehouses = pgTable("erp_warehouses", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 140 }).notNull(),
  city: varchar("city", { length: 100 }).notNull().default(""),
  address: varchar("address", { length: 240 }).notNull().default(""),
  manager: varchar("manager", { length: 120 }).notNull().default(""),
  capacityUnits: integer("capacity_units").notNull().default(5000),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const erpPurchaseOrders = pgTable("erp_purchase_orders", {
  id: serial("id").primaryKey(),
  poNumber: varchar("po_number", { length: 32 }).notNull().unique(),
  supplierId: integer("supplier_id"),
  supplierName: varchar("supplier_name", { length: 160 }).notNull(),
  warehouseCode: varchar("warehouse_code", { length: 32 }).notNull().default("MUM-MAIN"),
  status: varchar("status", { length: 30 }).notNull().default("ordered"), // draft | ordered | in_transit | received | cancelled
  expectedDate: varchar("expected_date", { length: 40 }).notNull().default(""),
  totalCents: integer("total_cents").notNull().default(0),
  notes: text("notes").notNull().default(""),
  items: jsonb("items")
    .$type<Array<{ productId: number; slug: string; name: string; qty: number; unitCostCents: number }>>()
    .notNull()
    .default([]),
  receivedAt: timestamp("received_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const erpStockMovements = pgTable("erp_stock_movements", {
  id: serial("id").primaryKey(),
  productId: integer("product_id"),
  productSlug: varchar("product_slug", { length: 120 }).notNull(),
  productName: varchar("product_name", { length: 160 }).notNull(),
  type: varchar("type", { length: 40 }).notNull(), // restock_po | manual_adjustment | warehouse_transfer | damaged | cycle_count
  delta: integer("delta").notNull(),
  balanceAfter: integer("balance_after").notNull().default(0),
  reference: varchar("reference", { length: 80 }).notNull().default(""),
  warehouseCode: varchar("warehouse_code", { length: 32 }).notNull().default("MUM-MAIN"),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const erpExpenses = pgTable("erp_expenses", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 180 }).notNull(),
  category: varchar("category", { length: 60 }).notNull().default("COGS"), // COGS | Shipping | Marketing | Operations | Payroll | Software
  vendor: varchar("vendor", { length: 140 }).notNull().default(""),
  amountCents: integer("amount_cents").notNull(),
  reference: varchar("reference", { length: 80 }).notNull().default(""),
  expenseDate: varchar("expense_date", { length: 40 }).notNull().default(""),
  status: varchar("status", { length: 30 }).notNull().default("paid"), // paid | pending | scheduled
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Small key/value table for app bookkeeping (e.g. "demo data was seeded once").
export const appMeta = pgTable("app_meta", {
  key: varchar("key", { length: 64 }).primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ---------- B2B: Bulk / Wholesale & Job Work (manufacturing) ----------

/** Inbound bulk / wholesale / corporate enquiries from the storefront (/bulk). */
export const bulkEnquiries = pgTable("bulk_enquiries", {
  id: serial("id").primaryKey(),
  enquiryNumber: varchar("enquiry_number", { length: 32 }).notNull().unique(),
  type: varchar("type", { length: 20 }).notNull().default("bulk"), // bulk | jobwork
  company: varchar("company", { length: 160 }).notNull(),
  contactName: varchar("contact_name", { length: 120 }).notNull(),
  email: varchar("email", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  gstin: varchar("gstin", { length: 20 }).notNull().default(""),
  country: varchar("country", { length: 80 }).notNull().default("India"),
  city: varchar("city", { length: 100 }).notNull().default(""),
  state: varchar("state", { length: 80 }).notNull().default(""),
  productType: varchar("product_type", { length: 120 }).notNull().default("Oversized Tee"),
  fabric: varchar("fabric", { length: 120 }).notNull().default("240gsm Combed Cotton"),
  quantity: integer("quantity").notNull().default(100),
  sizesBreakup: varchar("sizes_breakup", { length: 200 }).notNull().default(""),
  printing: varchar("printing", { length: 120 }).notNull().default("Screen Print"),
  customerSupplies: varchar("customer_supplies", { length: 200 }).notNull().default(""), // for job work: fabric/blanks/artwork supplied by client
  targetPriceCents: integer("target_price_cents"),
  deadline: varchar("deadline", { length: 40 }).notNull().default(""),
  notes: text("notes").notNull().default(""),
  status: varchar("status", { length: 30 }).notNull().default("new"), // new | contacted | quoted | won | lost
  quotedUnitCents: integer("quoted_unit_cents"),
  quotedTotalCents: integer("quoted_total_cents"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** Confirmed wholesale / bulk orders (B2B, tiered pricing, advance + balance). */
export const bulkOrders = pgTable("bulk_orders", {
  id: serial("id").primaryKey(),
  bulkNumber: varchar("bulk_number", { length: 32 }).notNull().unique(),
  enquiryId: integer("enquiry_id"),
  company: varchar("company", { length: 160 }).notNull(),
  contactName: varchar("contact_name", { length: 120 }).notNull(),
  email: varchar("email", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  gstin: varchar("gstin", { length: 20 }).notNull().default(""),
  billingAddress: text("billing_address").notNull().default(""),
  shippingAddress: text("shipping_address").notNull().default(""),
  state: varchar("state", { length: 80 }).notNull().default("Maharashtra"),
  items: jsonb("items")
    .$type<Array<{ productId: number; slug: string; name: string; qty: number; unitCents: number; sizes?: string }>>()
    .notNull()
    .default([]),
  subtotalCents: integer("subtotal_cents").notNull().default(0),
  discountPct: integer("discount_pct").notNull().default(0),
  discountCents: integer("discount_cents").notNull().default(0),
  gstCents: integer("gst_cents").notNull().default(0),
  freightCents: integer("freight_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull().default(0),
  advancePct: integer("advance_pct").notNull().default(50),
  advancePaidCents: integer("advance_paid_cents").notNull().default(0),
  balancePaidCents: integer("balance_paid_cents").notNull().default(0),
  paymentTerms: varchar("payment_terms", { length: 60 }).notNull().default("50% advance, 50% before dispatch"),
  status: varchar("status", { length: 30 }).notNull().default("quote"), // quote | confirmed | in_production | ready | dispatched | delivered | cancelled
  expectedDate: varchar("expected_date", { length: 40 }).notNull().default(""),
  invoiceNumber: varchar("invoice_number", { length: 40 }).notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** Job work orders — manufacturing services (cut & sew, printing, embroidery, dyeing) on client-supplied or our material. */
export const jobWorkOrders = pgTable("job_work_orders", {
  id: serial("id").primaryKey(),
  jobNumber: varchar("job_number", { length: 32 }).notNull().unique(),
  enquiryId: integer("enquiry_id"),
  clientCompany: varchar("client_company", { length: 160 }).notNull(),
  contactName: varchar("contact_name", { length: 120 }).notNull(),
  email: varchar("email", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  gstin: varchar("gstin", { length: 20 }).notNull().default(""),
  service: varchar("service", { length: 60 }).notNull().default("Cut & Sew"), // Cut & Sew | Screen Printing | Puff Print | Embroidery | Garment Dye | Full Package (CMT)
  garment: varchar("garment", { length: 120 }).notNull().default("Oversized Tee"),
  quantity: integer("quantity").notNull().default(100),
  ratePerPieceCents: integer("rate_per_piece_cents").notNull().default(0),
  materialSource: varchar("material_source", { length: 30 }).notNull().default("client"), // client | ours
  materialReceived: boolean("material_received").notNull().default(false),
  materialNotes: text("material_notes").notNull().default(""), // e.g. "120 kg 240gsm fabric, 3 artwork files"
  gstCents: integer("gst_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull().default(0),
  advancePaidCents: integer("advance_paid_cents").notNull().default(0),
  stage: varchar("stage", { length: 30 }).notNull().default("enquiry"), // enquiry | sampling | approved | cutting | stitching | printing | finishing | qc | packed | dispatched | completed | cancelled
  assignedTo: varchar("assigned_to", { length: 120 }).notNull().default(""),
  startDate: varchar("start_date", { length: 40 }).notNull().default(""),
  dueDate: varchar("due_date", { length: 40 }).notNull().default(""),
  producedQty: integer("produced_qty").notNull().default(0),
  rejectedQty: integer("rejected_qty").notNull().default(0),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** B2B / manufacturing portfolio entries shown on the public /about page. */
export const caseStudies = pgTable("case_studies", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  client: varchar("client", { length: 160 }).notNull(),
  industry: varchar("industry", { length: 80 }).notNull().default("D2C Brand"),
  service: varchar("service", { length: 80 }).notNull().default("Full Package (CMT)"),
  quantity: integer("quantity").notNull().default(0),
  year: varchar("year", { length: 10 }).notNull().default(""),
  headline: varchar("headline", { length: 200 }).notNull().default(""),
  summary: text("summary").notNull().default(""),
  metricLabel: varchar("metric_label", { length: 80 }).notNull().default(""),
  metricValue: varchar("metric_value", { length: 40 }).notNull().default(""),
  quote: text("quote").notNull().default(""),
  quoteAuthor: varchar("quote_author", { length: 120 }).notNull().default(""),
  image: varchar("image", { length: 600 }).notNull().default(""),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  featured: boolean("featured").notNull().default(false),
  published: boolean("published").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Stage-by-stage production log for job work & bulk orders. */
export const productionLogs = pgTable("production_logs", {
  id: serial("id").primaryKey(),
  refType: varchar("ref_type", { length: 20 }).notNull(), // jobwork | bulk
  refId: integer("ref_id").notNull(),
  refNumber: varchar("ref_number", { length: 32 }).notNull(),
  fromStage: varchar("from_stage", { length: 30 }),
  toStage: varchar("to_stage", { length: 30 }).notNull(),
  qty: integer("qty").notNull().default(0),
  note: text("note").notNull().default(""),
  actor: varchar("actor", { length: 60 }).notNull().default("admin"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ---------- Backend process tables ----------

/** Immutable timeline of everything that happens to an order (placed, paid, packed, shipped, cancelled…). */
export const orderEvents = pgTable("order_events", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  orderNumber: varchar("order_number", { length: 32 }).notNull(),
  type: varchar("type", { length: 40 }).notNull(), // placed | payment_captured | status_changed | cancelled | refunded | note | notification_sent
  fromStatus: varchar("from_status", { length: 30 }),
  toStatus: varchar("to_status", { length: 30 }),
  actor: varchar("actor", { length: 40 }).notNull().default("system"), // system | customer | admin
  message: text("message").notNull().default(""),
  meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Payment records (one per order, demo gateway — mirrors Razorpay-style fields). */
export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  orderNumber: varchar("order_number", { length: 32 }).notNull(),
  method: varchar("method", { length: 20 }).notNull(), // upi | card | cod
  gateway: varchar("gateway", { length: 40 }).notNull().default("demo-razorpay"),
  gatewayPaymentId: varchar("gateway_payment_id", { length: 80 }).notNull(),
  gatewayLinkId: varchar("gateway_link_id", { length: 80 }),
  checkoutUrl: text("checkout_url"),
  amountCents: integer("amount_cents").notNull(),
  currency: varchar("currency", { length: 8 }).notNull().default("INR"),
  status: varchar("status", { length: 20 }).notNull().default("captured"), // created | captured | pending_cod | collected | refunded | failed
  refundedCents: integer("refunded_cents").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** GST tax invoices generated for each order (sequential FY-based numbering). */
export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  invoiceNumber: varchar("invoice_number", { length: 40 }).notNull().unique(),
  orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  orderNumber: varchar("order_number", { length: 32 }).notNull(),
  customerName: varchar("customer_name", { length: 120 }).notNull(),
  customerEmail: varchar("customer_email", { length: 160 }).notNull(),
  billingAddress: text("billing_address").notNull().default(""),
  placeOfSupply: varchar("place_of_supply", { length: 80 }).notNull().default("Maharashtra"),
  taxableCents: integer("taxable_cents").notNull(),
  cgstCents: integer("cgst_cents").notNull().default(0),
  sgstCents: integer("sgst_cents").notNull().default(0),
  igstCents: integer("igst_cents").notNull().default(0),
  shippingCents: integer("shipping_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull(),
  lines: jsonb("lines")
    .$type<Array<{ description: string; hsn: string; qty: number; unitCents: number; taxableCents: number; gstRate: number; gstCents: number }>>()
    .notNull()
    .default([]),
  issuedAt: timestamp("issued_at").defaultNow().notNull(),
});

/** Outbound notifications queue (email / SMS / WhatsApp). A worker drains this table. */
export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  channel: varchar("channel", { length: 20 }).notNull(), // email | sms | whatsapp
  recipient: varchar("recipient", { length: 160 }).notNull(),
  template: varchar("template", { length: 60 }).notNull(), // order_confirmed | order_shipped | order_delivered | order_cancelled | low_stock | waitlist_restock | daily_digest
  subject: varchar("subject", { length: 200 }).notNull().default(""),
  body: text("body").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
  status: varchar("status", { length: 20 }).notNull().default("queued"), // queued | sent | failed
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error").notNull().default(""),
  sentAt: timestamp("sent_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Audit trail of every admin mutation. */
export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  actor: varchar("actor", { length: 60 }).notNull().default("admin"),
  action: varchar("action", { length: 20 }).notNull(), // create | update | delete | receive | cancel | login
  entity: varchar("entity", { length: 40 }).notNull(),
  entityId: varchar("entity_id", { length: 60 }).notNull().default(""),
  summary: varchar("summary", { length: 240 }).notNull().default(""),
  diff: jsonb("diff").$type<Record<string, unknown>>().notNull().default({}),
  ip: varchar("ip", { length: 60 }).notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Outgoing webhooks (e.g. to a 3PL, Zapier, Slack) fired on domain events. */
export const webhookEndpoints = pgTable("webhook_endpoints", {
  id: serial("id").primaryKey(),
  url: varchar("url", { length: 500 }).notNull(),
  events: jsonb("events").$type<string[]>().notNull().default(["order.placed"]),
  secret: varchar("secret", { length: 120 }).notNull().default(""),
  active: boolean("active").notNull().default(true),
  lastStatus: integer("last_status"),
  lastFiredAt: timestamp("last_fired_at"),
  failures: integer("failures").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Idempotency keys so a double-clicked checkout never creates two orders. */
export const idempotencyKeys = pgTable("idempotency_keys", {
  key: varchar("key", { length: 120 }).primaryKey(),
  scope: varchar("scope", { length: 40 }).notNull(),
  response: jsonb("response").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Product = typeof products.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type PromoCode = typeof promoCodes.$inferSelect;
export type Subscriber = typeof subscribers.$inferSelect;
