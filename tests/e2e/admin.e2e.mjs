// End-to-end test for the Super Admin, driven through a real Chromium browser.
//
// One-time setup (outside the project, so package.json stays untouched):
//   mkdir -p /tmp/bt && cd /tmp/bt && npm init -y && npm i playwright && npx playwright install --with-deps chromium
// Run:
//   cp tests/e2e/admin.e2e.mjs /tmp/bt/ && cd /tmp/bt && BASE=https://<preview-url> node admin.e2e.mjs
//
// Every record the test creates is tagged with a timestamp and deleted at the end.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "http://127.0.0.1:3000").replace(/\/$/, "");
const SHOTS = process.env.SHOTS || "/tmp/bt/shots";
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

const stamp = Date.now().toString().slice(-6);
const NAME = `E2E Tee ${stamp}`;
const SLUG = `e2e-tee-${stamp}`;
const CODE = `E2E${stamp}`;
const EMAIL = `e2e${stamp}@example.com`;
const REVIEW = `E2E review ${stamp}`;

const results = [];
const problems = [];
let current = "setup";

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.setDefaultTimeout(15000);

function watch(p, label) {
  p.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") problems.push(`[${label} · ${current}] console.${m.type()}: ${m.text().slice(0, 300)}`);
  });
  p.on("pageerror", (e) => problems.push(`[${label} · ${current}] UNCAUGHT ERROR: ${e.message.slice(0, 300)}`));
  p.on("response", (r) => {
    if (r.status() >= 400 && !/favicon/.test(r.url()) && !(r.status() === 401 && r.url().includes("admin-auth"))) problems.push(`[${label} · ${current}] HTTP ${r.status()} ${r.request().method()} ${r.url().replace(BASE, "")}`);
  });
  p.on("requestfailed", (r) => {
    const u = r.url();
    if (!/fonts\.(googleapis|gstatic)|pexels|_rsc=|\/api\/b2b\?/.test(u)) problems.push(`[${label} · ${current}] REQUEST FAILED ${r.method()} ${u.replace(BASE, "")} ${r.failure()?.errorText}`);
  });
}
watch(page, "desktop");

async function step(name, fn, p = page) {
  current = name;
  const t = Date.now();
  try {
    await fn();
    results.push(`PASS  ${name} (${Date.now() - t}ms)`);
  } catch (e) {
    results.push(`FAIL  ${name}: ${String(e.message).split("\n")[0].slice(0, 260)}`);
    await p.screenshot({ path: `${SHOTS}/FAIL-${name.replace(/[^a-z0-9]+/gi, "_")}.png` }).catch(() => {});
    await p.keyboard.press("Escape").catch(() => {});
    await p.keyboard.press("Escape").catch(() => {});
  }
}

const dialog = (p = page) => p.getByRole("dialog").last();
const toast = (text, p = page) => p.locator('[role="status"], [role="alert"]').filter({ hasText: text }).first();
const rowExact = (text, p = page) => p.locator("tbody tr").filter({ has: p.getByText(text, { exact: true }) }).first();
const sideNav = (label) => page.locator('aside nav[aria-label="Admin sections"]').getByRole("button", { name: label });
const title = (label, p = page) => p.locator("header h1").filter({ hasText: label });

async function hydrated(p = page, selector = "aside nav button") {
  await p.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      return !!el && Object.keys(el).some((k) => k.startsWith("__reactProps") || k.startsWith("__reactFiber"));
    },
    selector,
    { timeout: 20000 }
  );
}
async function scrollUnlocked(p = page) {
  const v = await p.evaluate(() => document.body.style.overflow);
  if (v === "hidden") throw new Error("Page scroll is still locked (body overflow hidden) after closing dialogs");
}
async function goSection(label) {
  await sideNav(label).click();
  await title(label).waitFor();
}

// ---------------------------------------------------------------- desktop
await step("Admin opens directly — login disabled (API open too)", async () => {
  const res = await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  if (!res || res.status() !== 200) throw new Error(`HTTP ${res?.status()}`);
  if (await page.locator("#admin-password").count()) throw new Error("login screen is still showing — login was not disabled");
  await page.locator("aside").waitFor({ timeout: 20000 });
  const ok = await page.request.get(`${BASE}/api/admin`);
  if (ok.status() !== 200) throw new Error(`admin API should be 200 without a cookie, got ${ok.status()}`);
});

await step("Dashboard hydrates with live data", async () => {
  await hydrated();
  await page.getByText("Revenue · last 7 days").waitFor();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/01-overview.png` });
});

await step("Switch through all 14 sections", async () => {
  for (const s of ["Products", "Orders", "Customers", "ERP", "Bulk & Job Work", "Company", "Operations", "Reviews", "Promo codes", "Subscribers", "Wishlist", "Media", "Storefront", "Overview"]) await goSection(s);
});

const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

await step("Product: create with uploaded images (toast clear of top bar)", async () => {
  await goSection("Products");
  await page.getByRole("button", { name: /New product/ }).first().click();
  const d = dialog();
  await d.getByRole("heading", { name: "New product" }).waitFor();
  await d.getByPlaceholder("Main Character Energy Tee").fill(NAME);
  await d.getByPlaceholder("1299.00").fill("1499.00");
  await d.locator('input[type="number"]').first().fill("7");
  await d.getByLabel("Upload product images").setInputFiles([
    { name: `e2e-front-${stamp}.png`, mimeType: "image/png", buffer: tinyPng },
    { name: `e2e-back-${stamp}.png`, mimeType: "image/png", buffer: tinyPng },
  ]);
  await d.locator('img[src^="/api/images/"]').nth(1).waitFor({ timeout: 15000 });
  const firstSrc = await d.locator('img[src^="/api/images/"]').first().getAttribute("src");
  await d.getByRole("button", { name: "Set main" }).first().click();
  const newFirstSrc = await d.locator('img[src^="/api/images/"]').first().getAttribute("src");
  if (!firstSrc || !newFirstSrc || firstSrc === newFirstSrc) throw new Error("Set main did not reorder uploaded images");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/02-product-form.png` });
  await d.getByRole("button", { name: "Create product" }).click();
  await toast("Product created").waitFor();
  const tb = await toast("Product created").boundingBox();
  const hb = await page.locator("header").first().boundingBox();
  if (tb && hb && tb.y < hb.y + hb.height) throw new Error("success message overlaps the top bar buttons");
  await d.waitFor({ state: "hidden" });
  await rowExact(NAME).waitFor();
});

await step("Product: Edit/Delete visible without sideways scrolling (1440 & 1280px)", async () => {
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(300);
    const wrap = await page.locator("table.admin-table").first().locator("xpath=..").boundingBox();
    const right = Math.min(width, wrap.x + wrap.width);
    for (const label of ["Edit", "Delete"]) {
      const box = await rowExact(NAME).getByRole("button", { name: label, exact: true }).boundingBox();
      if (!box) throw new Error(`${label} button not rendered at ${width}px`);
      if (box.x + box.width > right + 1) throw new Error(`${label} button cut off at ${width}px (ends at ${Math.round(box.x + box.width)}px, visible area ends at ${Math.round(right)}px)`);
    }
    const feat = await rowExact(NAME).getByRole("button", { name: /Feature/ }).boundingBox();
    const actions = await rowExact(NAME).locator("td").last().boundingBox();
    if (!feat || !actions || feat.x + feat.width > actions.x + 1) throw new Error(`Feature toggle is hidden under the Actions column at ${width}px`);
    if (width === 1280) await page.screenshot({ path: `${SHOTS}/03-products-1280.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/03-products-list.png` });
});

await step("Product: search filter + toolbar in one row", async () => {
  const s = await page.getByPlaceholder(/Search products/).boundingBox();
  const so = await page.getByLabel("Sort").boundingBox();
  if (!s || !so || Math.abs(s.y - so.y) > 12) throw new Error(`toolbar controls are stacked (search y=${s?.y}, sort y=${so?.y})`);
  await page.getByPlaceholder(/Search products/).fill(stamp);
  await page.waitForTimeout(300);
  const n = await page.locator("tbody tr").count();
  if (n !== 1) throw new Error(`expected 1 row for "${stamp}", got ${n}`);
  await page.getByPlaceholder(/Search products/).fill("");
});

await step("Product: edit price", async () => {
  await rowExact(NAME).getByRole("button", { name: "Edit", exact: true }).click();
  const d = dialog();
  await d.getByRole("heading", { name: "Edit product" }).waitFor();
  await d.getByPlaceholder("1299.00").fill("1599.00");
  await d.getByRole("button", { name: "Save changes" }).click();
  await toast("Product updated").waitFor();
  await d.waitFor({ state: "hidden" });
  await rowExact(NAME).filter({ hasText: "₹1,599.00" }).waitFor();
});

await step("Product: stock + button persists", async () => {
  await rowExact(NAME).getByRole("button", { name: "Increase stock" }).click();
  await rowExact(NAME).locator("td").nth(4).filter({ hasText: "8" }).waitFor();
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Refresh data" }).click();
  await toast("Data refreshed").waitFor();
  await rowExact(NAME).locator("td").nth(4).filter({ hasText: "8" }).waitFor();
});

await step("Product: feature on homepage", async () => {
  await rowExact(NAME).getByRole("button", { name: "Feature", exact: true }).click();
  await toast("featured on homepage").waitFor();
  await rowExact(NAME).getByRole("button", { name: "★ Featured" }).waitFor();
});

await step("Product: live on storefront with uploaded image", async () => {
  const p2 = await ctx.newPage();
  watch(p2, "storefront");
  const r = await p2.goto(`${BASE}/product/${SLUG}`, { waitUntil: "domcontentloaded" });
  if (!r || r.status() !== 200) throw new Error(`product page HTTP ${r?.status()}`);
  await p2.getByRole("heading", { name: NAME }).waitFor();
  const img = p2.locator('img[src^="/api/images/"]').first();
  await img.waitFor();
  const loaded = await img.evaluate((el) => el.complete && el.naturalWidth > 0);
  if (!loaded) throw new Error("uploaded product image failed to load on storefront");
  await p2.close();
});

await step("Product: duplicate", async () => {
  await rowExact(NAME).getByRole("button", { name: "Duplicate" }).click();
  const d = dialog();
  await d.getByRole("heading", { name: "Duplicate product" }).waitFor();
  await d.getByRole("button", { name: "Create product" }).click();
  await toast("Product duplicated").waitFor();
  await rowExact(`${NAME} (Copy)`).waitFor();
});

await step("Product: delete one (confirm dialog)", async () => {
  await rowExact(`${NAME} (Copy)`).getByRole("button", { name: "Delete", exact: true }).click();
  await dialog().getByRole("heading", { name: "Delete product?" }).waitFor();
  await dialog().getByRole("button", { name: "Delete", exact: true }).click();
  await toast("Product deleted").waitFor();
  await rowExact(`${NAME} (Copy)`).waitFor({ state: "detached" });
  await scrollUnlocked();
});

await step("Product: bulk select + delete", async () => {
  await page.getByPlaceholder(/Search products/).fill(stamp);
  await rowExact(NAME).getByRole("checkbox", { name: "Select row" }).check();
  await page.getByText("1 products selected").waitFor();
  await page.getByRole("button", { name: "Delete selected" }).click();
  await dialog().getByRole("button", { name: "Delete", exact: true }).click();
  await toast("Deleted 1 products").waitFor();
  await rowExact(NAME).waitFor({ state: "detached" });
  await page.getByPlaceholder(/Search products/).fill("");
});

await step("Promo: create → disable → edit → delete", async () => {
  await goSection("Promo codes");
  await page.getByRole("button", { name: /New promo/ }).first().click();
  let d = dialog();
  await d.getByPlaceholder("SUMMER20").fill(CODE);
  await d.getByPlaceholder("10").fill("15");
  await d.getByRole("button", { name: "Create code" }).click();
  await toast("Promo code created").waitFor();
  await rowExact(CODE).waitFor();
  await rowExact(CODE).getByRole("button", { name: "Disable code" }).click();
  await toast(`${CODE} disabled`).waitFor();
  const check = await (await page.request.get(`${BASE}/api/promo?code=${CODE}&subtotal=5000`)).json();
  if (check.valid !== false) throw new Error("disabled promo is still accepted at checkout");
  await rowExact(CODE).getByRole("button", { name: "Edit" }).click();
  d = dialog();
  await d.locator("select").first().selectOption("fixed");
  await d.getByPlaceholder("200.00").fill("200.00");
  await d.getByRole("button", { name: "Save changes" }).click();
  await toast("Promo code updated").waitFor();
  await rowExact(CODE).filter({ hasText: "₹200.00 off" }).waitFor();
  await rowExact(CODE).getByRole("button", { name: "Delete" }).click();
  await dialog().getByRole("button", { name: "Delete", exact: true }).click();
  await toast("Promo code deleted").waitFor();
  await rowExact(CODE).waitFor({ state: "detached" });
});

await step("Subscriber: add → edit → remove", async () => {
  await goSection("Subscribers");
  await page.getByRole("button", { name: /Add subscriber/ }).first().click();
  let d = dialog();
  await d.getByPlaceholder("fan@email.com").fill(EMAIL);
  await d.getByRole("button", { name: "Add subscriber" }).click();
  await toast("Subscriber added").waitFor();
  await rowExact(EMAIL).waitFor();
  await rowExact(EMAIL).getByRole("button", { name: "Edit" }).click();
  d = dialog();
  await d.locator('input[list="gnw-admin-sources"]').fill("tiktok");
  await d.getByRole("button", { name: "Save changes" }).click();
  await toast("Subscriber updated").waitFor();
  await rowExact(EMAIL).filter({ hasText: "tiktok" }).waitFor();
  await rowExact(EMAIL).getByRole("button", { name: "Remove" }).click();
  await dialog().getByRole("button", { name: "Remove", exact: true }).click();
  await toast("Subscriber removed").waitFor();
  await rowExact(EMAIL).waitFor({ state: "detached" });
});

await step("Review: create → edit → delete", async () => {
  await goSection("Reviews");
  await page.getByRole("button", { name: /New review/ }).first().click();
  let d = dialog();
  await d.locator("select").first().selectOption({ index: 1 });
  await d.getByPlaceholder("Maya R.").fill("E2E Reviewer");
  await d.getByPlaceholder("The perfect boxy fit").fill(REVIEW);
  await d.getByPlaceholder("How's the fit, quality, vibe?").fill("Automated browser test review.");
  await d.getByRole("button", { name: "Publish review" }).click();
  await toast("Review published").waitFor();
  await rowExact(REVIEW).waitFor();
  await rowExact(REVIEW).getByRole("button", { name: "Edit" }).click();
  d = dialog();
  await d.getByRole("button", { name: "3 stars" }).click();
  await d.getByRole("button", { name: "Save changes" }).click();
  await toast("Review updated").waitFor();
  await rowExact(REVIEW).getByRole("button", { name: "Delete" }).click();
  await dialog().getByRole("button", { name: "Delete", exact: true }).click();
  await toast("Review deleted").waitFor();
  await rowExact(REVIEW).waitFor({ state: "detached" });
});

await step("Order: create with line item", async () => {
  await goSection("Orders");
  await page.getByRole("button", { name: /New order/ }).first().click();
  const d = dialog();
  await d.getByPlaceholder("aarav@email.com").fill(EMAIL);
  await d.getByPlaceholder("Aarav Sharma").fill("E2E Buyer");
  await d.getByRole("button", { name: "+ Add item" }).click();
  await d.getByLabel("Deduct these items from inventory").uncheck();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/04-order-form.png` });
  await d.getByRole("button", { name: "Create order" }).click();
  await toast("Order created").waitFor();
  await rowExact(EMAIL).waitFor();
});

await step("Order: change status inline", async () => {
  await rowExact(EMAIL).locator("select").selectOption("shipped");
  await toast("shipped").waitFor();
});

await step("Order: view → edit → save", async () => {
  await rowExact(EMAIL).getByRole("button", { name: "View" }).click();
  let d = dialog();
  await d.getByText("E2E Buyer").first().waitFor();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/05-order-details.png` });
  await d.getByRole("button", { name: "Edit order" }).click();
  d = dialog();
  await d.getByRole("heading", { name: /Edit order/ }).waitFor();
  await d.getByRole("button", { name: "Save changes" }).click();
  await toast("Order updated").waitFor();
  await d.waitFor({ state: "hidden" });
});

await step("Order: Escape closes only top dialog, then delete (scroll unlocks)", async () => {
  await rowExact(EMAIL).getByRole("button", { name: "View" }).click();
  await dialog().getByRole("button", { name: "Delete order" }).click();
  await dialog().getByRole("heading", { name: "Delete order?" }).waitFor();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const open = await page.getByRole("dialog").count();
  if (open !== 1) throw new Error(`after Escape the order dialog should stay open, but ${open} dialogs are open`);
  await dialog().getByRole("button", { name: "Delete order" }).click();
  await dialog().getByRole("button", { name: "Delete", exact: true }).click();
  await toast("Order deleted").waitFor();
  await rowExact(EMAIL).waitFor({ state: "detached" });
  await page.waitForTimeout(300);
  if ((await page.getByRole("dialog").count()) !== 0) throw new Error("a dialog is still open");
  await scrollUnlocked();
});

await step("CRM: create VIP contact → 360° profile → notes & follow-up task → delete", async () => {
  await goSection("Customers");
  await page.getByText("Combined LTV").waitFor();
  await page.getByRole("button", { name: /New CRM customer/ }).first().click();
  let d = dialog();
  const crmEmail = `crm${stamp}@example.com`;
  await d.getByPlaceholder("ananya@email.com").fill(crmEmail);
  await d.getByPlaceholder("Ananya Rao").fill("CRM VIP Tester");
  await d.getByPlaceholder("@mayastyle").fill("@crmviptester");
  await d.getByPlaceholder("VIP, Size M, Early Access").fill("VIP, Size M, Seeding");
  await d.getByRole("button", { name: "Create customer" }).click();
  await toast("Customer added to CRM").waitFor();
  await rowExact("CRM VIP Tester").waitFor();

  // Open 360° Profile, save note, add follow-up task
  await rowExact("CRM VIP Tester").getByRole("button", { name: "360° Profile" }).click();
  d = dialog();
  await d.getByText("Lifetime Value").waitFor();
  await d.getByPlaceholder(/Add private CRM notes/).fill("Prefers 240gsm Washed Black.");
  await d.getByRole("button", { name: "Save note & segment" }).click();
  await toast("CRM note & segment saved").waitFor();
  await d.getByLabel("Follow-up task title").fill(`Send Friday drop preview ${stamp}`);
  await d.getByRole("button", { name: "Add", exact: true }).click();
  await toast("Follow-up task added").waitFor();
  await d.getByText(`Send Friday drop preview ${stamp}`).waitFor();
  await page.keyboard.press("Escape");
  await d.waitFor({ state: "detached" });

  // Switch to Follow-up Tasks queue and complete task
  await page.getByRole("button", { name: /Follow-up Tasks/ }).click();
  await page.getByText(`Send Friday drop preview ${stamp}`).waitFor();
  await page.getByLabel(`Complete "Send Friday drop preview ${stamp}"`).click();
  await toast("Task completed").waitFor();

  // Switch back to Directory and delete CRM customer
  await page.getByRole("button", { name: /Customer Directory/ }).click();
  await rowExact("CRM VIP Tester").getByRole("button", { name: "Delete" }).click();
  await dialog().getByRole("button", { name: "Delete data" }).click();
  await toast("Customer data deleted").waitFor();
  await rowExact("CRM VIP Tester").waitFor({ state: "detached" });

  await goSection("Wishlist");
  await page.getByText("Most wished").waitFor();
});

await step("ERP: P&L overview, Purchase Order receive, Stock Ledger, Supplier & Expense CRUD", async () => {
  await goSection("ERP");
  await page.getByText("Gross Revenue").waitFor();
  await page.getByText("Net Operating Profit").waitFor();
  await page.getByText("Inventory Valuation").waitFor();

  // 1. Create Purchase Order and Receive Stock
  await page.getByRole("button", { name: "+ New Purchase Order" }).click();
  let d = dialog();
  await d.getByRole("heading", { name: "New Purchase Order" }).waitFor();
  await d.getByPlaceholder("Batch notes, dye lot, freight terms…").fill(`E2E PO ${stamp}`);
  await d.getByRole("button", { name: "Create Purchase Order" }).click();
  await toast("Purchase Order created").waitFor();

  // Switch to Purchase Orders tab and receive it
  await page.getByRole("button", { name: /Purchase Orders/ }).click();
  const poRow = page.locator("tbody tr").first();
  await poRow.getByRole("button", { name: /Receive Stock/ }).click();
  await toast("stock incremented & COGS logged").waitFor();
  await poRow.getByRole("button", { name: "Delete" }).click();
  await dialog().getByRole("button", { name: "Delete", exact: true }).click();
  await toast("Purchase Order deleted").waitFor();

  // 2. Suppliers & Warehouses CRUD
  await page.getByRole("button", { name: /Suppliers/ }).click();
  await page.getByRole("button", { name: "+ New Supplier" }).click();
  d = dialog();
  const supName = `E2E Knit Mill ${stamp}`;
  await d.getByPlaceholder("Tiruppur Cotton Mills Pvt. Ltd.").fill(supName);
  await d.getByPlaceholder("Rajesh Kumar").fill("QA Vendor");
  await d.getByRole("button", { name: "Create Supplier" }).click();
  await toast("Supplier created").waitFor();
  const supCard = page.locator("div.rounded-2xl").filter({ has: page.getByRole("heading", { name: supName }) }).first();
  await supCard.getByRole("button", { name: "Delete" }).click();
  await dialog().getByRole("button", { name: "Delete", exact: true }).click();
  await toast("Supplier deleted").waitFor();

  // 3. Finance & Expenses CRUD
  await page.getByRole("button", { name: /Expenses/ }).click();
  await page.getByRole("button", { name: "+ Record Expense" }).click();
  d = dialog();
  const expTitle = `E2E Freight ${stamp}`;
  await d.getByPlaceholder("Instagram Creator Seeding Campaign").fill(expTitle);
  await d.getByRole("button", { name: "Record Expense" }).click();
  await toast("Expense recorded").waitFor();
  await rowExact(expTitle).getByRole("button", { name: "Delete" }).click();
  await dialog().getByRole("button", { name: "Delete", exact: true }).click();
  await toast("Expense deleted").waitFor();
});

await step("Overview quick-create opens and closes", async () => {
  await goSection("Overview");
  await page.getByRole("button", { name: "New promo code" }).click();
  await dialog().getByRole("heading", { name: "New promo code" }).waitFor();
  await page.keyboard.press("Escape");
  await dialog().waitFor({ state: "detached" });
  await scrollUnlocked();
});

await step("Storefront header 'Admin' link opens admin (1440 & 1024px)", async () => {
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await hydrated(page, "header nav a");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/06-header-${width}.png`, clip: { x: 0, y: 0, width, height: 110 } });
    // Playwright refuses to click if another element covers the link — exactly the old bug.
  await page.locator("header").getByRole("link", { name: "Admin", exact: true }).click({ timeout: 5000 });
    await page.waitForURL(/\/admin/);
    await page.locator("aside").getByText("Super Admin").waitFor();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
});

await step("Size guide modal shows real measurements", async () => {
  await page.goto(`${BASE}/product/main-character-oversized-tee`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Size guide" }).click();
  const d = page.getByRole("dialog");
  await d.getByRole("heading", { name: "Size guide" }).waitFor();
  await d.getByText("Boxy oversized fit.").waitFor();
  await d.getByText("Chest", { exact: true }).first().waitFor();
  await d.getByText("42\"").first().waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/10-size-guide.png` });
  await page.keyboard.press("Escape");
  await d.waitFor({ state: "detached" });
  const locked = await page.evaluate(() => document.body.style.overflow);
  if (locked === "hidden") throw new Error("size guide left the page scroll locked");
});

await step("Sold-out product → waitlist signup lands in admin", async () => {
  await page.goto(`${BASE}/product/butterfly-effect-puff-tee`, { waitUntil: "domcontentloaded" });
  await page.getByText("Sold out — join the restock list").waitFor();
  const wlEmail = `wl${stamp}@example.com`;
  await page.getByLabel("Email for restock alert").fill(wlEmail);
  await page.getByRole("button", { name: "Notify me" }).click();
  await page.getByText(/You're on the list|already on the list/i).waitFor({ timeout: 15000 });
  await page.screenshot({ path: `${SHOTS}/11-waitlist.png` });
  const data = await (await page.request.get(`${BASE}/api/admin`)).json();
  const found = (data.subscribers || []).find((s) => s.email === wlEmail && String(s.source).startsWith("waitlist:"));
  if (!found) throw new Error("waitlist signup did not reach the admin subscribers list");
});

await step("Live 'just purchased' card appears on the storefront", async () => {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  const card = page.locator('a[href^="/product/"]').filter({ hasText: "Just purchased" }).first();
  await card.waitFor({ timeout: 35000 });
  const hb = await page.locator("header").first().boundingBox();
  const cb = await card.boundingBox();
  if (!cb) throw new Error("social proof card has no bounding box");
  if (hb && cb.y < hb.y + hb.height) throw new Error("social proof card overlaps the header");
  if (cb.y + cb.height > 900) throw new Error("social proof card sits below the viewport");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/12-social-proof.png` });
});

await step("Storefront purchase flow (India): ₹ prices → UPI checkout → GST → confirmed", async () => {
  await page.goto(`${BASE}/product/main-character-oversized-tee`, { waitUntil: "domcontentloaded" });
  const pdp = await page.locator("main").innerText();
  if (!/₹1,299/.test(pdp)) throw new Error("PDP does not show Indian rupee price ₹1,299");
  if (/\$\d/.test(pdp)) throw new Error("PDP still shows a dollar price");
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: /Add to Bag/ }).click();
  await page.getByRole("heading", { name: /Your Bag/ }).waitFor();
  await page.getByRole("link", { name: /Checkout —/ }).click();
  await page.waitForURL(/\/checkout/);
  await page.getByPlaceholder("you@email.com").fill(EMAIL);
  await page.getByPlaceholder("98765 43210").fill("9876543210");
  await page.getByPlaceholder("Aarav").fill("E2E");
  await page.getByPlaceholder("Sharma").fill("Buyer");
  await page.getByPlaceholder("Flat 402, Sea Breeze Apartments, Hill Road").fill("Flat 12, Test Towers, Linking Road");
  await page.getByPlaceholder("400050").fill("400050");
  await page.getByPlaceholder("Mumbai").fill("Mumbai");
  await page.getByRole("button", { name: /Continue to payment/ }).click();
  // UPI is the default Indian payment method
  await page.getByPlaceholder("yourname@upi").fill("e2ebuyer@okhdfcbank");
  await page.getByRole("button", { name: /Review order/ }).click();
  const review = await page.locator("main").innerText();
  if (!/GST/.test(review)) throw new Error("GST line missing from order summary");
  if (!/Mumbai, Maharashtra — 400050/.test(review)) throw new Error("Indian address with PIN not rendered in review");
  await page.getByRole("button", { name: /place order/i }).click();
  await page.getByText("Order confirmed!").waitFor({ timeout: 25000 });
  await page.screenshot({ path: `${SHOTS}/13-order-confirmed.png` });
  const body = await page.locator("main").innerText();
  if (/₹0\.00/.test(body.split("Total paid")[1] ?? "")) throw new Error("confirmation screen shows ₹0.00 paid");
  if (!/UPI/.test(body)) throw new Error("confirmation does not show UPI payment method");
});

await step("B2B: /bulk enquiry → admin convert to job card → advance stages → bulk dispatch deducts stock", async () => {
  await page.goto(`${BASE}/bulk`, { waitUntil: "domcontentloaded" });
  await page.getByText("Wholesale slabs").waitFor();
  await page.getByRole("button", { name: /Job work \(manufacturing\)/ }).click();
  await page.getByPlaceholder("Nykaa Fashion / IIT Bombay Fest").fill(`E2E Textiles ${stamp}`);
  await page.getByPlaceholder("Rohan Mehta").fill("E2E Buyer");
  await page.getByPlaceholder("rohan@brand.in").fill(EMAIL);
  await page.getByPlaceholder("98200 00000").fill("9820000000");
  await page.locator('input[type="number"]').first().fill("200");
  await page.getByText(/\/pc/).first().waitFor();
  await page.getByRole("button", { name: /Request quote/ }).click();
  await page.getByText(/Enquiry received — JW-ENQ-/).waitFor({ timeout: 15000 });

  await page.goto(`${BASE}/admin?tab=b2b`, { waitUntil: "domcontentloaded" });
  await hydrated();
  await page.getByText("Open B2B pipeline").waitFor();
  const row = page.locator("tbody tr").filter({ hasText: `E2E Textiles ${stamp}` }).first();
  await row.waitFor();
  await row.getByRole("button", { name: "→ Job card" }).click();
  await toast("Job card created").waitFor();
  await page.getByRole("button", { name: /Job work \(/ }).click();
  const jrow = page.locator("tbody tr").filter({ hasText: `E2E Textiles ${stamp}` }).first();
  await jrow.getByRole("button", { name: /▶ sampling/ }).click();
  await toast(/→ sampling/).waitFor();
  await jrow.getByRole("button", { name: /▶ approved/ }).click();
  await toast(/→ approved/).waitFor();

  // Bulk order: create via API then dispatch → stock must drop
  const before = (await (await page.request.get(`${BASE}/api/products`)).json()).find((p) => p.slug === "no-thoughts-heavyweight-tee").stock;
  const bo = await (await page.request.post(`${BASE}/api/admin`, { data: { type: "bulkOrder", company: `E2E Wholesale ${stamp}`, contactName: "E2E", email: EMAIL, items: [{ slug: "no-thoughts-heavyweight-tee", qty: 100 }] } })).json();
  if (bo.discountPct !== 38) throw new Error(`expected 38% tier for 100 pcs, got ${bo.discountPct}`);
  await page.request.patch(`${BASE}/api/admin`, { data: { type: "bulkOrderStatus", id: bo.id, status: "dispatched" } });
  const after = (await (await page.request.get(`${BASE}/api/products`)).json()).find((p) => p.slug === "no-thoughts-heavyweight-tee").stock;
  if (after !== before - 100) throw new Error(`bulk dispatch did not deduct stock (${before} → ${after})`);
  await page.request.delete(`${BASE}/api/admin`, { data: { type: "bulkOrder", id: bo.id } });
  const ad = await (await page.request.get(`${BASE}/api/admin`)).json();
  for (const j of ad.jobWorkOrders.filter((x) => x.clientCompany.includes(stamp))) await page.request.delete(`${BASE}/api/admin`, { data: { type: "jobWork", id: j.id } });
  for (const q of ad.b2bEnquiries.filter((x) => x.company.includes(stamp))) await page.request.delete(`${BASE}/api/admin`, { data: { type: "b2bEnquiry", id: q.id } });
  await page.request.patch(`${BASE}/api/admin`, { data: { type: "product", id: ad.products.find((p) => p.slug === "no-thoughts-heavyweight-tee").id, stock: before } });
});

await step("About page + Company tab: profile edit, case study CRUD, publish to /about", async () => {
  const client = `E2E Studio ${stamp}`;
  const headline = `E2E headline ${stamp}`;

  // 1. Public /about renders seeded portfolio + company facts
  await page.goto(`${BASE}/about`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: /We make the tees/ }).waitFor();
  await page.getByText("Tiruppur Knit & Dye Unit").click().catch(async () => {
    await page.getByRole("button", { name: "Our units" }).click();
    await page.getByText("Tiruppur Knit & Dye Unit").waitFor();
  });
  await page.getByRole("button", { name: "Timeline" }).click();
  await page.getByText("Founded in Lower Parel").waitFor();
  await page.getByRole("button", { name: "Team" }).click();
  await page.getByText("Founder & CEO").waitFor();
  await page.locator("#portfolio").getByText("Nykaa Fashion").first().waitFor();
  // capability tabs + portfolio filters work
  await page.getByPlaceholder("Search clients, work, tags…").fill("nykaa");
  await page.waitForTimeout(300);
  if ((await page.locator("#portfolio article").count()) < 1) throw new Error("portfolio search returned no cards");
  await page.getByPlaceholder("Search clients, work, tags…").fill(`zzz-${stamp}`);
  await page.getByText("No projects match those filters").waitFor();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.screenshot({ path: `${SHOTS}/16-about.png` });

  // 2. Admin → Company: create a case study and verify it publishes to /about
  await page.goto(`${BASE}/admin?tab=company`, { waitUntil: "domcontentloaded" });
  await hydrated();
  await page.getByText("Portfolio projects").waitFor();
  await page.getByRole("button", { name: "+ Case study" }).click();
  let d = dialog();
  await d.locator('input[placeholder^="Nykaa Fashion"]').fill(client);
  await d.locator('input[placeholder^="An 8,500-piece"]').fill(headline);
  await d.locator('textarea[placeholder^="What we made"]').fill("Automated portfolio test entry.");
  await d.locator('input[placeholder="On-time dispatch"]').fill("Turnaround");
  await d.locator('input[placeholder="18 days"]').fill("9 days");
  await d.getByRole("button", { name: "Add to portfolio" }).click();
  await toast("Case study added to portfolio").waitFor();
  await page.getByText(client).first().waitFor();

  await page.goto(`${BASE}/about`, { waitUntil: "domcontentloaded" });
  await page.locator("#portfolio").getByText(headline).waitFor();

  // 3. Feature + unpublish toggles
  await page.goto(`${BASE}/admin?tab=company`, { waitUntil: "domcontentloaded" });
  await hydrated();
  const cardEl = page.locator("[data-case-id]").filter({ hasText: client }).first();
  await cardEl.waitFor();
  await cardEl.getByRole("button", { name: "★ Feature" }).click();
  await toast("Featured on /about").waitFor();
  await cardEl.getByRole("button", { name: "Unpublish" }).click();
  await toast("Hidden from /about").waitFor();
  await page.goto(`${BASE}/about`, { waitUntil: "domcontentloaded" });
  if (await page.locator("#portfolio").getByText(headline).count()) throw new Error("unpublished case study is still on /about");

  // 4. Company profile edit → live on /about
  await page.goto(`${BASE}/admin?tab=company`, { waitUntil: "domcontentloaded" });
  await hydrated();
  await page.getByRole("button", { name: "Company profile" }).click();
  const tagline = `Precision knitwear, manufactured in India — ${stamp}`;
  const tagInput = page.locator('div:has(> span:text-is("Tagline")) input');
  await tagInput.fill(tagline);
  await page.getByText("Unsaved changes to the company profile").waitFor();
  await page.getByRole("button", { name: "Save & publish", exact: true }).click();
  await toast("Company profile saved").waitFor();
  await page.goto(`${BASE}/about`, { waitUntil: "domcontentloaded" });
  await page.getByText(tagline).waitFor();

  // restore original tagline + delete test case study
  const admin = await (await page.request.get(`${BASE}/api/admin`)).json();
  await page.request.patch(`${BASE}/api/admin`, { data: { type: "companyProfile", tagline: "Heavyweight tees, made in India — from our own mills to your wardrobe." } });
  for (const c of admin.caseStudies.filter((x) => x.client === client)) {
    await page.request.delete(`${BASE}/api/admin`, { data: { type: "caseStudy", id: c.id } });
  }
  if (!admin.caseStudies.some((c) => c.client.includes("Nykaa"))) throw new Error("seeded portfolio case studies are missing");
});

await step("Backend process: idempotency, GST invoice, timeline, state machine, Ops tab", async () => {
  // Idempotent checkout: replaying the same key must not create a second order
  const body = { email: EMAIL, fullName: "E2E Buyer", phone: "9876543210", addressLine: "Flat 1", city: "Mumbai", state: "Maharashtra", zip: "400050", shippingMethod: "Standard", paymentMethod: "upi", shippingCents: 9900, items: [{ slug: "no-thoughts-heavyweight-tee", size: "M", color: "Washed Black", qty: 1 }] };
  const key = `e2e-idem-${stamp}`;
  const r1 = await (await page.request.post(`${BASE}/api/orders`, { data: body, headers: { "Idempotency-Key": key } })).json();
  const r2 = await (await page.request.post(`${BASE}/api/orders`, { data: body, headers: { "Idempotency-Key": key } })).json();
  if (!r1.orderNumber || r1.orderNumber !== r2.orderNumber) throw new Error("idempotency key did not dedupe checkout");
  if (!/^GW\/\d{4}-\d{2}\/\d{5}$/.test(r1.invoiceNumber)) throw new Error(`bad invoice number ${r1.invoiceNumber}`);

  // Customer tracking payload has timeline + payment + invoice; wrong email is rejected
  const track = await (await page.request.get(`${BASE}/api/orders?orderNumber=${r1.orderNumber}&email=${encodeURIComponent(EMAIL)}`)).json();
  if (!Array.isArray(track.timeline) || track.timeline.length < 3) throw new Error("order timeline missing");
  if (track.payment?.status !== "captured") throw new Error("payment not captured");
  const forbidden = await page.request.get(`${BASE}/api/orders/invoice?orderNumber=${r1.orderNumber}&email=wrong@x.com`);
  if (forbidden.status() !== 403) throw new Error(`invoice leaked to wrong email (HTTP ${forbidden.status()})`);
  const inv = await page.request.get(`${BASE}/api/orders/invoice?orderNumber=${r1.orderNumber}&email=${encodeURIComponent(EMAIL)}`);
  if (inv.status() !== 200 || !(await inv.text()).includes("TAX INVOICE")) throw new Error("GST invoice HTML not served");

  // State machine: confirmed → delivered must be rejected; confirmed → packed allowed
  const bad = await page.request.patch(`${BASE}/api/orders`, { data: { id: r1.orderId, status: "delivered" } });
  if (bad.status() !== 409) throw new Error(`invalid transition was accepted (HTTP ${bad.status()})`);
  const ok = await page.request.patch(`${BASE}/api/orders`, { data: { id: r1.orderId, status: "packed" } });
  if (ok.status() !== 200) throw new Error("valid transition rejected");

  // Storefront track page renders invoice download + timeline
  await page.goto(`${BASE}/track`, { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder("GNW-123456").fill(r1.orderNumber);
  await page.getByPlaceholder("you@email.com").fill(EMAIL);
  await page.getByRole("button", { name: /Track my order/ }).click();
  await page.getByText("GST Tax Invoice").waitFor({ timeout: 15000 });
  await page.getByText("Order timeline").waitFor();
  await page.getByText(/Payment captured via UPI/).waitFor();

  // Admin → Operations tab shows queue + payments + audit, and the cron runner works
  await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  await hydrated();
  await goSection("Operations");
  await page.getByText("Payments captured").waitFor();
  await page.getByRole("button", { name: /Payments \(/ }).click();
  await page.getByText(r1.orderNumber).first().waitFor();
  await page.getByRole("button", { name: "Background jobs" }).click();
  await page.locator("button", { hasText: "Run" }).last().click();
  await toast(/Job "all" completed/).waitFor({ timeout: 20000 });
  await page.getByText(/"queueDepth": 0/).waitFor();

  // cleanup this order
  await page.request.delete(`${BASE}/api/admin`, { data: { type: "order", id: r1.orderId } });
});

await step("Track order by email + self-service cancel restores stock", async () => {
  await page.goto(`${BASE}/track`, { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder("you@email.com").fill(EMAIL);
  await page.getByRole("button", { name: /Find my orders/ }).click();
  await page.getByText("E2E Buyer").first().waitFor({ timeout: 15000 });
  await page.getByRole("button", { name: "Cancel order" }).click();
  await page.getByRole("button", { name: "Yes, cancel" }).click();
  await page.getByText(/has been cancelled and stock restored/i).waitFor({ timeout: 15000 });
});

await step("Quick View modal on /shop", async () => {
  await page.goto(`${BASE}/shop`, { waitUntil: "domcontentloaded" });
  const qv = page.locator('button[aria-label^="Quick view "]').first();
  await qv.waitFor({ timeout: 15000 });
  await qv.click({ force: true });
  const d = dialog();
  await d.getByRole("link", { name: /View full details/ }).waitFor();
  await page.keyboard.press("Escape");
  await d.waitFor({ state: "detached" });
});

await step("Mix & Match 3-Tee Pack Builder (/bundles) unlocks 15% off", async () => {
  await page.goto(`${BASE}/bundles`, { waitUntil: "domcontentloaded" });
  const firstAdd = page.getByRole("button", { name: /\+ Add to Pack/ }).first();
  await firstAdd.waitFor({ timeout: 15000 });
  await firstAdd.click();
  await page.getByRole("button", { name: /\+ Add to Pack/ }).nth(1).click();
  await page.getByRole("button", { name: /\+ Add to Pack/ }).nth(2).click();
  await page.getByText("15% OFF UNLOCKED").waitFor();
  await page.getByRole("button", { name: /Add 3-Tee Pack —/ }).click();
  await page.getByRole("heading", { name: /Your Bag/ }).waitFor();
  await page.getByText(/BUNDLE15/).waitFor();
  await page.getByRole("button", { name: "Close cart" }).click();
});

await step("Street Style Lookbook (/lookbook) loads and adds fit", async () => {
  await page.goto(`${BASE}/lookbook`, { waitUntil: "domcontentloaded" });
  await page.getByText("Worn in the").waitFor();
  const addFit = page.getByRole("button", { name: /Add Fit/ }).first();
  await addFit.waitFor({ timeout: 15000 });
  await addFit.click();
  await page.getByRole("heading", { name: /Your Bag/ }).waitFor();
  await page.getByRole("button", { name: "Close cart" }).click();
});

await step("Admin Media Library & Storefront Settings work", async () => {
  await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  await hydrated();
  await goSection("Media");
  await page.getByText("Drop product photos here").waitFor();
  await goSection("Storefront");
  await page.getByText("Live storefront banners & thresholds").waitFor();
  await page.getByRole("button", { name: "Save storefront settings" }).click();
  await toast("Storefront settings saved").waitFor();
});

// ---------------------------------------------------------------- mobile
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const m = await mctx.newPage();
m.setDefaultTimeout(15000);
watch(m, "mobile");
await step(
  "Mobile: admin loads, sections + modal work",
  async () => {
    await m.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await m.locator('header nav[aria-label="Admin sections"] button').first().waitFor({ timeout: 20000 });
    await hydrated(m, 'header nav[aria-label="Admin sections"] button');
    await m.waitForTimeout(600);
    await m.screenshot({ path: `${SHOTS}/07-mobile-overview.png` });
    await m.locator('header nav[aria-label="Admin sections"]').getByRole("button", { name: /Products/ }).click();
    await title("Products", m).waitFor();
    await m.getByRole("button", { name: /New/ }).first().click();
    await dialog(m).getByRole("heading", { name: "New product" }).waitFor();
    await m.waitForTimeout(700);
    await m.screenshot({ path: `${SHOTS}/08-mobile-modal.png` });
    await m.keyboard.press("Escape");
  },
  m
);

await step("Mobile: quick add works without hover → bag opens", async () => {
  await m.goto(`${BASE}/shop`, { waitUntil: "domcontentloaded" });
  const qa = m.locator("button", { hasText: "Quick Add" }).first();
  await qa.waitFor({ timeout: 20000 });
  await qa.click();
  await m.getByRole("heading", { name: /Your Bag/ }).waitFor();
  if (!m.url().endsWith("/shop")) throw new Error(`Quick Add navigated to ${m.url()}`);
  await m.waitForTimeout(400);
  await m.screenshot({ path: `${SHOTS}/14-mobile-quick-add.png` });
  await m.getByRole("button", { name: "Close cart" }).click();
  await m.getByRole("heading", { name: /Your Bag/ }).waitFor({ state: "detached" });
});

// ---------------------------------------------------------------- cleanup + report
current = "cleanup";
const leftovers = await (await page.request.get(`${BASE}/api/admin`)).json();
const left = [
  ...leftovers.products.filter((x) => x.name.includes(stamp)).map((x) => ({ type: "product", id: x.id })),
  ...leftovers.promos.filter((x) => x.code === CODE).map((x) => ({ type: "promo", id: x.id })),
  ...leftovers.subscribers.filter((x) => String(x.email).includes(stamp)).map((x) => ({ type: "subscriber", id: x.id })),
  ...leftovers.reviews.filter((x) => x.title === REVIEW).map((x) => ({ type: "review", id: x.id })),
  ...leftovers.orders.filter((x) => x.email === EMAIL).map((x) => ({ type: "order", id: x.id })),
];
for (const l of left) await page.request.delete(`${BASE}/api/admin`, { data: l }).catch(() => {});
await page.request.delete(`${BASE}/api/admin`, { data: { type: "customer", email: EMAIL } }).catch(() => {});
await page.request.delete(`${BASE}/api/admin`, { data: { type: "customer", email: `crm${stamp}@example.com` } }).catch(() => {});
for (const c of leftovers.caseStudies || []) {
  if (String(c.client).includes(stamp)) await page.request.delete(`${BASE}/api/admin`, { data: { type: "caseStudy", id: c.id } }).catch(() => {});
}
for (const sup of leftovers.erpSuppliers || []) {
  if (String(sup.name).includes("E2E Knit Mill")) {
    await page.request.delete(`${BASE}/api/admin`, { data: { type: "erpSupplier", id: sup.id } }).catch(() => {});
  }
}
for (const ex of leftovers.erpExpenses || []) {
  if (String(ex.title).includes("E2E Freight") || String(ex.notes).includes("Tiruppur Knit & Dye Mills")) {
    await page.request.delete(`${BASE}/api/admin`, { data: { type: "erpExpense", id: ex.id } }).catch(() => {});
  }
}
const uploads = await (await page.request.get(`${BASE}/api/upload`)).json().catch(() => ({ files: [] }));
for (const u of uploads.files || []) {
  if (String(u.filename).includes(stamp)) {
    await page.request.delete(`${BASE}/api/upload`, { data: { id: u.id } }).catch(() => {});
  }
}

await step("/admin/login bounces to the dashboard (no login page)", async () => {
  await page.goto(`${BASE}/admin/login`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/admin$/, { timeout: 15000 });
  await page.locator("aside").waitFor({ timeout: 20000 });
  if (await page.locator("#admin-password").count()) throw new Error("login screen rendered even though login is disabled");
  await page.screenshot({ path: `${SHOTS}/15-no-login.png` });
});

await browser.close();
console.log(`\nBASE: ${BASE}`);
console.log(results.join("\n"));
const passed = results.filter((r) => r.startsWith("PASS")).length;
console.log(`\n${passed}/${results.length} steps passed · test data left behind: ${left.length} (cleaned)`);
console.log(`\nBrowser problems (${problems.length}):`);
console.log(problems.length ? [...new Set(problems)].slice(0, 40).join("\n") : "none");
process.exit(passed === results.length ? 0 : 1);
