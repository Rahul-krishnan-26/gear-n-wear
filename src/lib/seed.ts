import { db } from "@/db";
import { products, reviews, promoCodes } from "@/db/schema";
import { sql } from "drizzle-orm";
import { SEED_PRODUCTS, SEED_REVIEWS } from "./data";

/**
 * Makes sure the database is ready before any page or API uses it:
 *
 *  1. Creates any missing tables / columns (idempotent). The app therefore works
 *     on a brand-new database even if `drizzle-kit push` was never run.
 *  2. Seeds the demo catalog, reviews and promo codes exactly ONCE. A marker row in
 *     `app_meta` records that seeding happened, so anything deleted in the Super
 *     Admin stays deleted — even if a table becomes empty and the server restarts.
 */
const SCHEMA_SQL = [
  `CREATE TABLE IF NOT EXISTS "products" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar(120) NOT NULL,
    "name" varchar(160) NOT NULL,
    "tagline" varchar(200),
    "description" text NOT NULL,
    "price_cents" integer NOT NULL,
    "compare_at_cents" integer,
    "category" varchar(80) NOT NULL,
    "collection" varchar(80) NOT NULL,
    "colors" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "sizes" jsonb DEFAULT '["XS","S","M","L","XL"]'::jsonb NOT NULL,
    "images" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "rating" numeric(3, 2) DEFAULT '4.8' NOT NULL,
    "review_count" integer DEFAULT 0 NOT NULL,
    "badge" varchar(40),
    "featured" boolean DEFAULT false NOT NULL,
    "stock" integer DEFAULT 50 NOT NULL,
    "views" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "products_slug_unique" UNIQUE("slug")
  )`,
  `CREATE TABLE IF NOT EXISTS "reviews" (
    "id" serial PRIMARY KEY NOT NULL,
    "product_id" integer NOT NULL,
    "author" varchar(80) NOT NULL,
    "rating" integer NOT NULL,
    "title" varchar(160) NOT NULL,
    "body" text NOT NULL,
    "verified" boolean DEFAULT true NOT NULL,
    "helpful" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "reviews_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE cascade ON UPDATE no action
  )`,
  `CREATE TABLE IF NOT EXISTS "orders" (
    "id" serial PRIMARY KEY NOT NULL,
    "order_number" varchar(32) NOT NULL,
    "email" varchar(160) NOT NULL,
    "full_name" varchar(120) NOT NULL,
    "address_line" varchar(400) NOT NULL,
    "city" varchar(140) NOT NULL,
    "zip" varchar(20) NOT NULL,
    "country" varchar(80) NOT NULL,
    "shipping_method" varchar(40) NOT NULL,
    "subtotal_cents" integer NOT NULL,
    "shipping_cents" integer NOT NULL,
    "tax_cents" integer NOT NULL,
    "discount_cents" integer DEFAULT 0 NOT NULL,
    "promo_code" varchar(40),
    "total_cents" integer NOT NULL,
    "status" varchar(30) DEFAULT 'confirmed' NOT NULL,
    "items" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "orders_order_number_unique" UNIQUE("order_number")
  )`,
  `CREATE TABLE IF NOT EXISTS "promo_codes" (
    "id" serial PRIMARY KEY NOT NULL,
    "code" varchar(40) NOT NULL,
    "type" varchar(20) NOT NULL,
    "value" integer NOT NULL,
    "min_subtotal_cents" integer DEFAULT 0 NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "uses" integer DEFAULT 0 NOT NULL,
    "max_uses" integer,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "promo_codes_code_unique" UNIQUE("code")
  )`,
  `CREATE TABLE IF NOT EXISTS "subscribers" (
    "id" serial PRIMARY KEY NOT NULL,
    "email" varchar(160) NOT NULL,
    "source" varchar(40) DEFAULT 'footer' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "subscribers_email_unique" UNIQUE("email")
  )`,
  `CREATE TABLE IF NOT EXISTS "wishlist_items" (
    "id" serial PRIMARY KEY NOT NULL,
    "visitor_id" varchar(64) NOT NULL,
    "product_slug" varchar(120) NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "uploaded_images" (
    "id" serial PRIMARY KEY NOT NULL,
    "filename" varchar(200) NOT NULL,
    "mime_type" varchar(80) NOT NULL,
    "size_bytes" integer NOT NULL,
    "data_base64" text NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "crm_customers" (
    "id" serial PRIMARY KEY NOT NULL,
    "email" varchar(160) NOT NULL,
    "full_name" varchar(120) DEFAULT '' NOT NULL,
    "phone" varchar(40) DEFAULT '' NOT NULL,
    "instagram" varchar(80) DEFAULT '' NOT NULL,
    "segment" varchar(40) DEFAULT 'Regular' NOT NULL,
    "tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "notes" text DEFAULT '' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "crm_customers_email_unique" UNIQUE("email")
  )`,
  `CREATE TABLE IF NOT EXISTS "crm_tasks" (
    "id" serial PRIMARY KEY NOT NULL,
    "customer_email" varchar(160) NOT NULL,
    "title" varchar(200) NOT NULL,
    "due_date" varchar(40) DEFAULT '' NOT NULL,
    "priority" varchar(20) DEFAULT 'normal' NOT NULL,
    "done" boolean DEFAULT false NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "erp_suppliers" (
    "id" serial PRIMARY KEY NOT NULL,
    "name" varchar(160) NOT NULL,
    "contact_name" varchar(120) DEFAULT '' NOT NULL,
    "email" varchar(160) DEFAULT '' NOT NULL,
    "phone" varchar(40) DEFAULT '' NOT NULL,
    "location" varchar(120) DEFAULT '' NOT NULL,
    "specialty" varchar(160) DEFAULT '240gsm Heavyweight Blanks' NOT NULL,
    "lead_time_days" integer DEFAULT 14 NOT NULL,
    "payment_terms" varchar(60) DEFAULT 'Net 30' NOT NULL,
    "rating" integer DEFAULT 5 NOT NULL,
    "status" varchar(30) DEFAULT 'active' NOT NULL,
    "notes" text DEFAULT '' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "erp_warehouses" (
    "id" serial PRIMARY KEY NOT NULL,
    "code" varchar(32) NOT NULL,
    "name" varchar(140) NOT NULL,
    "city" varchar(100) DEFAULT '' NOT NULL,
    "address" varchar(240) DEFAULT '' NOT NULL,
    "manager" varchar(120) DEFAULT '' NOT NULL,
    "capacity_units" integer DEFAULT 5000 NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "erp_warehouses_code_unique" UNIQUE("code")
  )`,
  `CREATE TABLE IF NOT EXISTS "erp_purchase_orders" (
    "id" serial PRIMARY KEY NOT NULL,
    "po_number" varchar(32) NOT NULL,
    "supplier_id" integer,
    "supplier_name" varchar(160) NOT NULL,
    "warehouse_code" varchar(32) DEFAULT 'MUM-MAIN' NOT NULL,
    "status" varchar(30) DEFAULT 'ordered' NOT NULL,
    "expected_date" varchar(40) DEFAULT '' NOT NULL,
    "total_cents" integer DEFAULT 0 NOT NULL,
    "notes" text DEFAULT '' NOT NULL,
    "items" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "received_at" timestamp,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "erp_purchase_orders_po_number_unique" UNIQUE("po_number")
  )`,
  `CREATE TABLE IF NOT EXISTS "erp_stock_movements" (
    "id" serial PRIMARY KEY NOT NULL,
    "product_id" integer,
    "product_slug" varchar(120) NOT NULL,
    "product_name" varchar(160) NOT NULL,
    "type" varchar(40) NOT NULL,
    "delta" integer NOT NULL,
    "balance_after" integer DEFAULT 0 NOT NULL,
    "reference" varchar(80) DEFAULT '' NOT NULL,
    "warehouse_code" varchar(32) DEFAULT 'MUM-MAIN' NOT NULL,
    "note" text DEFAULT '' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "erp_expenses" (
    "id" serial PRIMARY KEY NOT NULL,
    "title" varchar(180) NOT NULL,
    "category" varchar(60) DEFAULT 'COGS' NOT NULL,
    "vendor" varchar(140) DEFAULT '' NOT NULL,
    "amount_cents" integer NOT NULL,
    "reference" varchar(80) DEFAULT '' NOT NULL,
    "expense_date" varchar(40) DEFAULT '' NOT NULL,
    "status" varchar(30) DEFAULT 'paid' NOT NULL,
    "notes" text DEFAULT '' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "order_events" (
    "id" serial PRIMARY KEY NOT NULL,
    "order_id" integer NOT NULL,
    "order_number" varchar(32) NOT NULL,
    "type" varchar(40) NOT NULL,
    "from_status" varchar(30),
    "to_status" varchar(30),
    "actor" varchar(40) DEFAULT 'system' NOT NULL,
    "message" text DEFAULT '' NOT NULL,
    "meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "order_events_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE cascade ON UPDATE no action
  )`,
  `CREATE TABLE IF NOT EXISTS "payments" (
    "id" serial PRIMARY KEY NOT NULL,
    "order_id" integer NOT NULL,
    "order_number" varchar(32) NOT NULL,
    "method" varchar(20) NOT NULL,
    "gateway" varchar(40) DEFAULT 'demo-razorpay' NOT NULL,
    "gateway_payment_id" varchar(80) NOT NULL,
    "amount_cents" integer NOT NULL,
    "currency" varchar(8) DEFAULT 'INR' NOT NULL,
    "status" varchar(20) DEFAULT 'captured' NOT NULL,
    "refunded_cents" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE cascade ON UPDATE no action
  )`,
  `ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "gateway_link_id" varchar(80)`,
  `ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "checkout_url" text`,
  `CREATE TABLE IF NOT EXISTS "invoices" (
    "id" serial PRIMARY KEY NOT NULL,
    "invoice_number" varchar(40) NOT NULL,
    "order_id" integer NOT NULL,
    "order_number" varchar(32) NOT NULL,
    "customer_name" varchar(120) NOT NULL,
    "customer_email" varchar(160) NOT NULL,
    "billing_address" text DEFAULT '' NOT NULL,
    "place_of_supply" varchar(80) DEFAULT 'Maharashtra' NOT NULL,
    "taxable_cents" integer NOT NULL,
    "cgst_cents" integer DEFAULT 0 NOT NULL,
    "sgst_cents" integer DEFAULT 0 NOT NULL,
    "igst_cents" integer DEFAULT 0 NOT NULL,
    "shipping_cents" integer DEFAULT 0 NOT NULL,
    "total_cents" integer NOT NULL,
    "lines" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "issued_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "invoices_invoice_number_unique" UNIQUE("invoice_number"),
    CONSTRAINT "invoices_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE cascade ON UPDATE no action
  )`,
  `CREATE TABLE IF NOT EXISTS "notifications" (
    "id" serial PRIMARY KEY NOT NULL,
    "channel" varchar(20) NOT NULL,
    "recipient" varchar(160) NOT NULL,
    "template" varchar(60) NOT NULL,
    "subject" varchar(200) DEFAULT '' NOT NULL,
    "body" text NOT NULL,
    "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
    "status" varchar(20) DEFAULT 'queued' NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "last_error" text DEFAULT '' NOT NULL,
    "sent_at" timestamp,
    "created_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "audit_logs" (
    "id" serial PRIMARY KEY NOT NULL,
    "actor" varchar(60) DEFAULT 'admin' NOT NULL,
    "action" varchar(20) NOT NULL,
    "entity" varchar(40) NOT NULL,
    "entity_id" varchar(60) DEFAULT '' NOT NULL,
    "summary" varchar(240) DEFAULT '' NOT NULL,
    "diff" jsonb DEFAULT '{}'::jsonb NOT NULL,
    "ip" varchar(60) DEFAULT '' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "webhook_endpoints" (
    "id" serial PRIMARY KEY NOT NULL,
    "url" varchar(500) NOT NULL,
    "events" jsonb DEFAULT '["order.placed"]'::jsonb NOT NULL,
    "secret" varchar(120) DEFAULT '' NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "last_status" integer,
    "last_fired_at" timestamp,
    "failures" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "idempotency_keys" (
    "key" varchar(120) PRIMARY KEY NOT NULL,
    "scope" varchar(40) NOT NULL,
    "response" jsonb DEFAULT '{}'::jsonb NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "bulk_enquiries" (
    "id" serial PRIMARY KEY NOT NULL,
    "enquiry_number" varchar(32) NOT NULL,
    "type" varchar(20) DEFAULT 'bulk' NOT NULL,
    "company" varchar(160) NOT NULL,
    "contact_name" varchar(120) NOT NULL,
    "email" varchar(160) NOT NULL,
    "phone" varchar(40) DEFAULT '' NOT NULL,
    "gstin" varchar(20) DEFAULT '' NOT NULL,
    "country" varchar(80) DEFAULT 'India' NOT NULL,
    "city" varchar(100) DEFAULT '' NOT NULL,
    "state" varchar(80) DEFAULT '' NOT NULL,
    "product_type" varchar(120) DEFAULT 'Oversized Tee' NOT NULL,
    "fabric" varchar(120) DEFAULT '240gsm Combed Cotton' NOT NULL,
    "quantity" integer DEFAULT 100 NOT NULL,
    "sizes_breakup" varchar(200) DEFAULT '' NOT NULL,
    "printing" varchar(120) DEFAULT 'Screen Print' NOT NULL,
    "customer_supplies" varchar(200) DEFAULT '' NOT NULL,
    "target_price_cents" integer,
    "deadline" varchar(40) DEFAULT '' NOT NULL,
    "notes" text DEFAULT '' NOT NULL,
    "status" varchar(30) DEFAULT 'new' NOT NULL,
    "quoted_unit_cents" integer,
    "quoted_total_cents" integer,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "bulk_enquiries_enquiry_number_unique" UNIQUE("enquiry_number")
  )`,
  `CREATE TABLE IF NOT EXISTS "bulk_orders" (
    "id" serial PRIMARY KEY NOT NULL,
    "bulk_number" varchar(32) NOT NULL,
    "enquiry_id" integer,
    "company" varchar(160) NOT NULL,
    "contact_name" varchar(120) NOT NULL,
    "email" varchar(160) NOT NULL,
    "phone" varchar(40) DEFAULT '' NOT NULL,
    "gstin" varchar(20) DEFAULT '' NOT NULL,
    "billing_address" text DEFAULT '' NOT NULL,
    "shipping_address" text DEFAULT '' NOT NULL,
    "state" varchar(80) DEFAULT 'Maharashtra' NOT NULL,
    "items" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "subtotal_cents" integer DEFAULT 0 NOT NULL,
    "discount_pct" integer DEFAULT 0 NOT NULL,
    "discount_cents" integer DEFAULT 0 NOT NULL,
    "gst_cents" integer DEFAULT 0 NOT NULL,
    "freight_cents" integer DEFAULT 0 NOT NULL,
    "total_cents" integer DEFAULT 0 NOT NULL,
    "advance_pct" integer DEFAULT 50 NOT NULL,
    "advance_paid_cents" integer DEFAULT 0 NOT NULL,
    "balance_paid_cents" integer DEFAULT 0 NOT NULL,
    "payment_terms" varchar(60) DEFAULT '50% advance, 50% before dispatch' NOT NULL,
    "status" varchar(30) DEFAULT 'quote' NOT NULL,
    "expected_date" varchar(40) DEFAULT '' NOT NULL,
    "invoice_number" varchar(40) DEFAULT '' NOT NULL,
    "notes" text DEFAULT '' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "bulk_orders_bulk_number_unique" UNIQUE("bulk_number")
  )`,
  `CREATE TABLE IF NOT EXISTS "job_work_orders" (
    "id" serial PRIMARY KEY NOT NULL,
    "job_number" varchar(32) NOT NULL,
    "enquiry_id" integer,
    "client_company" varchar(160) NOT NULL,
    "contact_name" varchar(120) NOT NULL,
    "email" varchar(160) NOT NULL,
    "phone" varchar(40) DEFAULT '' NOT NULL,
    "gstin" varchar(20) DEFAULT '' NOT NULL,
    "service" varchar(60) DEFAULT 'Cut & Sew' NOT NULL,
    "garment" varchar(120) DEFAULT 'Oversized Tee' NOT NULL,
    "quantity" integer DEFAULT 100 NOT NULL,
    "rate_per_piece_cents" integer DEFAULT 0 NOT NULL,
    "material_source" varchar(30) DEFAULT 'client' NOT NULL,
    "material_received" boolean DEFAULT false NOT NULL,
    "material_notes" text DEFAULT '' NOT NULL,
    "gst_cents" integer DEFAULT 0 NOT NULL,
    "total_cents" integer DEFAULT 0 NOT NULL,
    "advance_paid_cents" integer DEFAULT 0 NOT NULL,
    "stage" varchar(30) DEFAULT 'enquiry' NOT NULL,
    "assigned_to" varchar(120) DEFAULT '' NOT NULL,
    "start_date" varchar(40) DEFAULT '' NOT NULL,
    "due_date" varchar(40) DEFAULT '' NOT NULL,
    "produced_qty" integer DEFAULT 0 NOT NULL,
    "rejected_qty" integer DEFAULT 0 NOT NULL,
    "notes" text DEFAULT '' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "job_work_orders_job_number_unique" UNIQUE("job_number")
  )`,
  `CREATE TABLE IF NOT EXISTS "case_studies" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar(120) NOT NULL,
    "client" varchar(160) NOT NULL,
    "industry" varchar(80) DEFAULT 'D2C Brand' NOT NULL,
    "service" varchar(80) DEFAULT 'Full Package (CMT)' NOT NULL,
    "quantity" integer DEFAULT 0 NOT NULL,
    "year" varchar(10) DEFAULT '' NOT NULL,
    "headline" varchar(200) DEFAULT '' NOT NULL,
    "summary" text DEFAULT '' NOT NULL,
    "metric_label" varchar(80) DEFAULT '' NOT NULL,
    "metric_value" varchar(40) DEFAULT '' NOT NULL,
    "quote" text DEFAULT '' NOT NULL,
    "quote_author" varchar(120) DEFAULT '' NOT NULL,
    "image" varchar(600) DEFAULT '' NOT NULL,
    "tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "featured" boolean DEFAULT false NOT NULL,
    "published" boolean DEFAULT true NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "case_studies_slug_unique" UNIQUE("slug")
  )`,
  `CREATE TABLE IF NOT EXISTS "production_logs" (
    "id" serial PRIMARY KEY NOT NULL,
    "ref_type" varchar(20) NOT NULL,
    "ref_id" integer NOT NULL,
    "ref_number" varchar(32) NOT NULL,
    "from_stage" varchar(30),
    "to_stage" varchar(30) NOT NULL,
    "qty" integer DEFAULT 0 NOT NULL,
    "note" text DEFAULT '' NOT NULL,
    "actor" varchar(60) DEFAULT 'admin' NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "production_logs_ref_idx" ON "production_logs" ("ref_type", "ref_id")`,
  `CREATE INDEX IF NOT EXISTS "order_events_order_id_idx" ON "order_events" ("order_id")`,
  `CREATE INDEX IF NOT EXISTS "notifications_status_idx" ON "notifications" ("status")`,
  `CREATE INDEX IF NOT EXISTS "audit_logs_created_at_idx" ON "audit_logs" ("created_at")`,
  `CREATE INDEX IF NOT EXISTS "orders_email_idx" ON "orders" (lower("email"))`,
  `CREATE TABLE IF NOT EXISTS "app_meta" (
    "key" varchar(64) PRIMARY KEY NOT NULL,
    "value" text NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  )`,
  `ALTER TABLE "bulk_enquiries" ADD COLUMN IF NOT EXISTS "country" varchar(80) DEFAULT 'India' NOT NULL`,
  // Columns added after the first release — backfilled on older databases.
  `ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "views" integer DEFAULT 0 NOT NULL`,
  `ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "helpful" integer DEFAULT 0 NOT NULL`,
  `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "discount_cents" integer DEFAULT 0 NOT NULL`,
  `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "promo_code" varchar(40)`,
  `DO $$ BEGIN
    IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='orders' AND column_name='address_line' AND character_maximum_length < 400) THEN
      ALTER TABLE "orders" ALTER COLUMN "address_line" TYPE varchar(400);
    END IF;
    IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='orders' AND column_name='city' AND character_maximum_length < 140) THEN
      ALTER TABLE "orders" ALTER COLUMN "city" TYPE varchar(140);
    END IF;
  END $$`,
];

const SEED_MARKER = "demo_seeded";

let ready: Promise<void> | null = null;

/** Safe to call from anywhere, any number of times — the work runs once per server process. */
export function ensureSeeded(): Promise<void> {
  if (!ready) {
    ready = initialize().catch((err) => {
      ready = null; // allow a retry on the next request (e.g. database was still starting)
      console.error("[db] initialization failed:", err);
      throw err;
    });
  }
  return ready;
}

async function count(tx: { execute: typeof db.execute }, table: "products" | "promo_codes") {
  const res = await tx.execute(sql.raw(`SELECT count(*)::int AS n FROM "${table}"`));
  return Number(res.rows[0]?.n ?? 0);
}

async function initialize() {
  await db.transaction(async (tx) => {
    // Serialize initialization across concurrent requests and processes.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(4210815)`);
    for (const statement of SCHEMA_SQL) await tx.execute(sql.raw(statement));
    // Sample catalog, partners, reviews, and finances are preview data only.
    if (process.env.STORE_DEMO_DATA !== "1") return;

    // Ensure BUNDLE15 exists once for the Mix & Match 3-Tee Pack Builder
    const bundleMarker = await tx.execute(sql`SELECT 1 FROM "app_meta" WHERE "key" = 'bundle_promo_seeded' LIMIT 1`);
    if (bundleMarker.rows.length === 0) {
      await tx.execute(
        sql`INSERT INTO "promo_codes" ("code", "type", "value", "min_subtotal_cents", "active") VALUES ('BUNDLE15', 'percent', 15, 299900, true) ON CONFLICT ("code") DO NOTHING`
      );
      await tx.execute(
        sql`INSERT INTO "app_meta" ("key", "value") VALUES ('bundle_promo_seeded', ${new Date().toISOString()}) ON CONFLICT ("key") DO NOTHING`
      );
    }

    // Seed initial ERP suppliers, warehouses, POs, and expenses once (Indian supply chain, INR in paise)
    const erpMarker = await tx.execute(sql`SELECT 1 FROM "app_meta" WHERE "key" = 'erp_seeded' LIMIT 1`);
    if (erpMarker.rows.length === 0) {
      await tx.execute(sql`
        INSERT INTO "erp_suppliers" ("name", "contact_name", "email", "phone", "location", "specialty", "lead_time_days", "payment_terms", "rating", "status", "notes")
        VALUES
          ('Tiruppur Knit & Dye Mills', 'Senthil Kumar', 'orders@tiruppurknits.in', '+91 94430 12345', 'Tiruppur, Tamil Nadu', '240gsm Combed Cotton Blanks & Garment Dye', 10, 'Net 30', 5, 'active', 'Primary cut-and-sew partner. GSTIN 33AABCT1234K1Z2. Pre-shrunk bio-wash.'),
          ('InkLab Puff & Screen Studio', 'Neha Deshmukh', 'production@inklab.co.in', '+91 98204 55678', 'Lower Parel, Mumbai', '3D Puff Print, Discharge & Vintage Crackle', 7, '50% Advance', 5, 'active', 'Handles all graphic & puff-print runs with 48h sample turnaround.'),
          ('Surat Woven Labels & Packaging', 'Hardik Patel', 'hello@suratlabels.in', '+91 99090 77889', 'Surat, Gujarat', 'Woven Neck Labels, Hangtags & Compostable Mailers', 12, 'Net 15', 4, 'active', 'FSC-certified mailers and custom jacquard neck tags.')
      `);
      await tx.execute(sql`
        INSERT INTO "erp_warehouses" ("code", "name", "city", "address", "manager", "capacity_units", "active")
        VALUES
          ('MUM-MAIN', 'Mumbai HQ & Fulfilment Centre', 'Mumbai, Maharashtra', 'Unit 14, Todi Mills, Lower Parel', 'Rohan Mehta', 12000, true),
          ('BLR-3PL', 'Bengaluru South India 3PL', 'Bengaluru, Karnataka', 'Plot 48, Bommasandra Industrial Area', 'Priya Nair', 8000, true)
        ON CONFLICT ("code") DO NOTHING
      `);
      await tx.execute(sql`
        INSERT INTO "erp_purchase_orders" ("po_number", "supplier_id", "supplier_name", "warehouse_code", "status", "expected_date", "total_cents", "notes", "items", "received_at")
        VALUES
          ('PO-1001', 1, 'Tiruppur Knit & Dye Mills', 'MUM-MAIN', 'received', '2026-10-28', 4800000, 'SS26 Drop 03 core restock', '[{"productId":1,"slug":"main-character-oversized-tee","name":"Main Character Energy Tee","qty":50,"unitCostCents":49000},{"productId":3,"slug":"no-thoughts-heavyweight-tee","name":"No Thoughts Just Vibes Tee","qty":50,"unitCostCents":47000}]'::jsonb, now() - interval '4 days'),
          ('PO-1002', 2, 'InkLab Puff & Screen Studio', 'MUM-MAIN', 'in_transit', '2026-11-12', 4160000, 'Butterfly Effect restock batch + Offline Mode run', '[{"productId":8,"slug":"butterfly-effect-puff-tee","name":"Butterfly Effect Puff Print Tee","qty":40,"unitCostCents":54000},{"productId":2,"slug":"offline-mode-graphic-tee","name":"Offline Mode Graphic Tee","qty":40,"unitCostCents":50000}]'::jsonb, null)
        ON CONFLICT ("po_number") DO NOTHING
      `);
      await tx.execute(sql`
        INSERT INTO "erp_stock_movements" ("product_id", "product_slug", "product_name", "type", "delta", "balance_after", "reference", "warehouse_code", "note")
        VALUES
          (1, 'main-character-oversized-tee', 'Main Character Energy Tee', 'restock_po', 50, 142, 'PO-1001', 'MUM-MAIN', 'Received SS26 Drop 03 restock from Tiruppur Knit & Dye'),
          (3, 'no-thoughts-heavyweight-tee', 'No Thoughts Just Vibes Tee', 'restock_po', 50, 210, 'PO-1001', 'MUM-MAIN', 'Received 240gsm blanks batch')
      `);
      await tx.execute(sql`
        INSERT INTO "erp_expenses" ("title", "category", "vendor", "amount_cents", "reference", "expense_date", "status", "notes")
        VALUES
          ('SS26 Drop 03 Blanks & Dye Batch', 'COGS', 'Tiruppur Knit & Dye Mills', 4800000, 'PO-1001', '2026-10-28', 'paid', '100 heavyweight tees @ ₹480 avg COGS (incl. 5% GST input credit)'),
          ('Instagram & YouTube Creator Seeding Kit', 'Marketing', 'Creator Collective India', 1500000, 'INV-882', '2026-11-01', 'paid', '15 creator mailer boxes + courier'),
          ('Lower Parel Warehouse & Delhivery 3PL Retainer', 'Operations', 'Delhivery Fulfilment', 2200000, 'INV-904', '2026-11-03', 'paid', 'Monthly pick-and-pack storage fee')
      `);
      await tx.execute(
        sql`INSERT INTO "app_meta" ("key", "value") VALUES ('erp_seeded', ${new Date().toISOString()}) ON CONFLICT ("key") DO NOTHING`
      );
    }

    // Seed the company portfolio (case studies) once — admin can edit/delete freely afterwards
    const portfolioMarker = await tx.execute(sql`SELECT 1 FROM "app_meta" WHERE "key" = 'portfolio_seeded' LIMIT 1`);
    if (portfolioMarker.rows.length === 0) {
      await tx.execute(sql`
        INSERT INTO "case_studies"
          ("slug", "client", "industry", "service", "quantity", "year", "headline", "summary", "metric_label", "metric_value", "quote", "quote_author", "image", "tags", "featured")
        VALUES
          ('nykaa-fashion-oversized-drop', 'Nykaa Fashion (private label)', 'D2C Retail', 'Full Package (CMT)', 8500, '2026', 'An 8,500-piece oversized drop in 18 days', 'Sourced 240gsm combed cotton, ran garment dye and puff print in-house, then packed to Nykaa''s spec with woven neck labels. Two size-set approvals before bulk cutting kept the rejection rate under 1.5%.', 'On-time dispatch', '18 days', 'Fit consistency was better than our previous three vendors combined.', 'Category Buyer, Nykaa Fashion', 'https://images.pexels.com/photos/5632397/pexels-photo-5632397.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=700', '["CMT","Puff print","Garment dye"]', true),
          ('iit-bombay-mood-india', 'IIT Bombay — Mood Indigo', 'Education / Fest', 'Screen Printing', 14000, '2025', '14,000 fest tees delivered before gates opened', 'Six-colour screen print on 200gsm bio-wash cotton with a size-curve built from last year''s fest data. Split dispatch across Mumbai and Bengaluru so volunteers got kits on day zero.', 'Zero delayed kits', '14,000 pcs', 'They handled our largest ever merch order without a single escalation.', 'Head of Sponsorship, Mood Indigo', 'https://images.pexels.com/photos/1181675/pexels-photo-1181675.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=700', '["Screen print","Bulk","Institutional"]', true),
          ('blue-tokyo-cafe-merch', 'Blue Tokai Coffee Roasters', 'Café / Retail', 'Embroidery', 2400, '2026', 'Embroidered staff uniforms across 40+ cafés', 'Polo and tee programme with tonal chest embroidery, colour-matched to brand guidelines and size-mapped per store roster. Monthly replenishment runs now on auto-reorder.', 'Reorder rate', '92%', 'Uniforms finally look the same in Delhi and Bengaluru.', 'Retail Operations Lead', 'https://images.pexels.com/photos/3184357/pexels-photo-3184357.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=700', '["Embroidery","Uniforms","Replenishment"]', true),
          ('zomato-corp-gifting', 'Zomato — Corporate Gifting', 'Corporate', 'Cut & Sew', 6000, '2025', '6,000 premium gift kits for an all-hands offsite', 'Heavyweight tees plus upcycled off-cut tote bags, individually boxed with a printed thank-you card. Kitted and dispatched to four cities from our Mumbai unit.', 'Kit accuracy', '100%', 'Kits reached four cities in the same week.', 'People Ops Manager', 'https://images.pexels.com/photos/3184291/pexels-photo-3184291.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=700', '["Corporate","Kits","Packaging"]', false),
          ('bombay-shirt-co-jobwork', 'Bombay Shirt Company', 'D2C Brand', 'Garment Dye', 3200, '2026', 'Pigment dye job work on client-supplied blanks', 'Client supplied 3,200 stitched blanks; we ran pigment dye and enzyme wash to match their archived shade card, then finished and polybagged to their QA checklist.', 'Shade match', 'Delta E < 1.0', 'The only job-work partner who matched our legacy shades.', 'Production Head', 'https://images.pexels.com/photos/5947045/pexels-photo-5947045.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=700', '["Job work","Garment dye","Blanks"]', false),
          ('royal-enfield-rider-club', 'Royal Enfield Rider Club', 'Automotive / Community', 'Full Package (CMT)', 4500, '2025', 'Rider club merch for a 12-city tour', 'Vintage-wash tees with discharge print that holds up to sun and road dust, dispatched city-wise ahead of each tour leg.', 'Cities covered', '12', 'Prints survived a full Himalayan leg.', 'Community Manager', 'https://images.pexels.com/photos/2116475/pexels-photo-2116475.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=700', '["Discharge print","Tour","Vintage wash"]', false)
        ON CONFLICT ("slug") DO NOTHING
      `);
      await tx.execute(sql`INSERT INTO "app_meta" ("key", "value") VALUES ('portfolio_seeded', ${new Date().toISOString()}) ON CONFLICT ("key") DO NOTHING`);
    }

    const marker = await tx.execute(sql`SELECT 1 FROM "app_meta" WHERE "key" = ${SEED_MARKER} LIMIT 1`);
    if (marker.rows.length > 0) return; // already seeded once — never re-seed

    if ((await count(tx, "products")) === 0) {
      const inserted = await tx
        .insert(products)
        .values(
          SEED_PRODUCTS.map((p) => ({
            slug: p.slug,
            name: p.name,
            tagline: p.tagline,
            description: p.description,
            priceCents: p.priceCents,
            compareAtCents: p.compareAtCents,
            category: p.category,
            collection: p.collection,
            colors: p.colors,
            sizes: p.sizes,
            images: p.images,
            rating: p.rating,
            reviewCount: p.reviewCount,
            badge: p.badge,
            featured: p.featured,
            stock: p.stock,
            views: Math.floor(800 + Math.random() * 9000),
          }))
        )
        .returning({ id: products.id, slug: products.slug });

      const slugToId = new Map(inserted.map((r) => [r.slug, r.id]));
      const reviewRows = SEED_REVIEWS.filter((r) => slugToId.has(r.productSlug)).map((r, i) => ({
        productId: slugToId.get(r.productSlug)!,
        author: r.author,
        rating: r.rating,
        title: r.title,
        body: r.body,
        verified: false,
        helpful: (i * 7) % 23,
      }));
      if (reviewRows.length > 0) await tx.insert(reviews).values(reviewRows);
    }

    {
      await tx.insert(promoCodes).values([
        { code: "WELCOME10", type: "percent", value: 10, minSubtotalCents: 0, active: true, maxUses: null },
        { code: "STUDENT15", type: "percent", value: 15, minSubtotalCents: 149900, active: true, maxUses: 500 },
        { code: "FREESHIP", type: "freeship", value: 0, minSubtotalCents: 0, active: true, maxUses: null },
        { code: "DROP200", type: "fixed", value: 20000, minSubtotalCents: 129900, active: true, maxUses: 200 },
      ]).onConflictDoNothing({ target: promoCodes.code });
    }

    await tx.execute(
      sql`INSERT INTO "app_meta" ("key", "value") VALUES (${SEED_MARKER}, ${new Date().toISOString()}) ON CONFLICT ("key") DO NOTHING`
    );
  });
}
