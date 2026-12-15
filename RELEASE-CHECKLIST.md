# Gear N Wear release checklist

## What changed
- Homepage hero copy stays editable from Super Admin. Hero product pricing is drawn from the catalog. Removed hard-coded sales/review counters and purchase pop-ups. Fresh databases do not get demo records unless explicitly enabled.
- Bulk quote conversion requires an actual catalog item. Repeated conversion returns the same quote. Dispatch checks and deducts inventory in one transaction; repeating dispatch does not deduct again. Production stages can’t be skipped. Enquiries accept international destinations and are held for manual export quotes rather than domestic pricing.
- Purchase-order receipt posts inventory only once and records supplier expenses as pending until payment is confirmed.
- Notification records are not marked sent when a provider is missing. Apps Script requires a matching shared secret and reports setup errors without echoing an HTML error page.
- Existing rows are preserved. Additive schema changes add a destination country to wholesale enquiries with an India default and widen legacy checkout address fields. Existing historic invoices and order totals are not rewritten.

## Before updating the live site
1. Back up your Gear N Wear PostgreSQL database. Run the app on a separate preview database first, with `STORE_DEMO_DATA=0`. Keep test credentials away from production. Use the existing database/schema only when deploying the verified release.
2. In Super Admin, review existing products, images, promotions, reviews and public case studies. Older installs may already contain samples. Edit or unpublish those records deliberately. Confirm pricing and policies for your genuine products.
3. Enter and verify your company details, support contacts, shipping/returns terms and invoice settings. Have your accountant confirm classification, tax and invoice treatment for real retail, job work and export orders. The app's wholesale apparel estimate uses the same 5%/18% apparel thresholds as retail; it is not an export tax quote.
4. Configure and test the authorized Gmail relay in **Operations** using the separate Apps Script guide. A manual send or an external scheduler is required to drain the queue. Install nothing and send nothing to customers until you're ready. Set `ADMIN_ALERT_EMAIL` to your verified operations inbox if you want internal alerts.
5. For online checkout configure Razorpay test keys and a signed test webhook on preview; personally verify a test payment, a successful return and an expired reservation. Do not use production keys in a demo environment. Indian COD does not need a payment gateway. International wholesale uses manual quotes; international retail checkout and PayPal are not enabled by this build.
6. Before opening the shop, place and cancel one test COD order on a disposable database, check inventory and tracking, and check that your production deployment requires an admin password. Review README for Vercel and Supabase connection settings.

## Repeat tests
- `npm ci`, `npm run build` (with a local or preview `DATABASE_URL`).
- A fresh disposable local database: `TEST_ADMIN_PASSWORD=... node tests/e2e/release.http.mjs`.
- The Chromium test is `tests/e2e/homepage-hero.e2e.mjs`; install Playwright separately as explained in the test.

## Verification in this build

Production build and TypeScript compilation passed. The release HTTP suite ran against disposable PostgreSQL, and Chromium verified the desktop/mobile homepage edit and mobile product-to-checkout flow. Gmail verification used a mock relay, not a real send. Razorpay live payments, export tax/shipping and the production environment were not tested. No live data was changed.
