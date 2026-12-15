// Run only against a fresh, disposable production build and PostgreSQL database.
// TEST_ADMIN_PASSWORD=<local> node tests/e2e/release.http.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
const base = new URL(process.env.BASE || "http://127.0.0.1:3000");
assert.equal(base.hostname, "127.0.0.1");
const password = process.env.TEST_ADMIN_PASSWORD;
assert.ok(password);
let cookie = "";

async function request(path, expected, { method = "GET", data, admin = false, headers } = {}) {
  const response = await fetch(new URL(path, base), {
    method, headers: { "content-type": "application/json", ...headers, ...(admin ? { cookie } : {}) },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  const text = await response.text();
  if (expected === "failure") assert.ok(response.status >= 400, `${path}: ${text.slice(0, 300)}`);
  else assert.equal(response.status, expected, `${path}: ${text.slice(0, 300)}`);
  return { response, text, json: response.headers.get("content-type")?.includes("json") ? JSON.parse(text) : null };
}
const admin = (method, data, expected = 200) => request("/api/admin", expected, { method, data, admin: true });
const shop = async () => (await request("/api/products", 200)).json;

const home = await request("/", 200);
assert.doesNotMatch(home.text, /80,000\+|2\.8k sold|50k\+ posts|Maya R\./);
assert.match((await request("/about", 200)).text, /GEAR N WEAR/i);
assert.deepEqual(await shop(), [], "A fresh production database must not contain sample products");
assert.deepEqual((await request("/api/social-proof", 200)).json, { items: [] });
assert.doesNotMatch((await request("/bundles", 200)).text, /save 15%/i);
console.log("PASS storefront: no automatic demo catalog, testimonials, or inactive offers");

await request("/api/admin", 401);
const login = await request("/api/admin-auth", 200, { method: "POST", data: { password } });
cookie = login.response.headers.get("set-cookie").split(";")[0];
assert.ok(cookie);
const logo = "/logo.png";
const product = (await admin("POST", { type: "product", name: "Release test heavyweight tee", slug: "release-test-tee", description: "Retail and wholesale fixture", priceCents: 350000, stock: 80, colors: ["Black"], sizes: ["M"], images: [logo], featured: true }, 201)).json;
assert.equal((await shop()).find((p) => p.id === product.id).stock, 80);
assert.match((await request("/shop?page=bogus", 200)).text, /Release test heavyweight tee/);
assert.match((await request("/", 200)).text, /₹3,500\.00/);
await admin("PATCH", { type: "settings", freeShippingCents: 250000 });
assert.match((await request("/shop", 200)).text, /₹2,500\.00/);
console.log("PASS admin catalog creation, featured item pricing and shop settings");

const orderInput = { email: "retail-fixture@example.com", fullName: "Retail Fixture", addressLine: "House 10, " + "Long address ".repeat(18), city: "Tiruppur", state: "Tamil Nadu", zip: "641601", phone: "9876543210", country: "India", shippingId: "standard", paymentMethod: "cod", items: [{ slug: product.slug, qty: 2, color: "Black", size: "M" }] };
await admin("POST", { type: "promo", code: "RETRYSHIP", promoType: "freeship", value: 0, maxUses: 1 }, 201);
orderInput.promoCode = "RETRYSHIP";
const promoUses = async () => (await request("/api/admin", 200, { admin: true })).json.promos.find(p => p.code === "RETRYSHIP").uses;
const orderRequest = (data, expected, key) => request("/api/orders", expected, { method: "POST", data, headers: { "idempotency-key": key } });
await orderRequest({ ...orderInput, expectedTotalCents: 1 }, 409, "released-test-invalid-total");
assert.equal((await shop())[0].stock, 80);
const order = (await orderRequest(orderInput, 201, "released-test-retail-order")).json;
const retry = (await orderRequest(orderInput, 201, "released-test-retail-order")).json;
assert.equal(retry.orderNumber, order.orderNumber);
assert.equal((await shop())[0].stock, 78);
const lookup = `/api/orders?orderNumber=${order.orderNumber}`;
await request(lookup + "&email=wrong@example.com", 404);
const tracking = (await request(lookup + "&email=" + orderInput.email, 200)).json;
assert.equal(tracking.taxCents, 126000);
assert.equal(tracking.totalCents, 830900);
assert.equal(await promoUses(), 1);
const cancel = () => request("/api/orders", 200, { method: "PATCH", data: { action: "cancel", orderNumber: order.orderNumber, email: orderInput.email } });
await Promise.all([cancel(), cancel()]);
await cancel();
assert.equal(await promoUses(), 0);
const queued = (await request("/api/ops", 200, { admin: true })).json.notifications;
assert.equal(queued.filter(n => n.channel === "email" && n.subject === `Order ${order.orderNumber} cancelled`).length, 1);
assert.equal((await shop())[0].stock, 80);
await orderRequest({ ...orderInput, paymentMethod: "online" }, 503, "released-test-online-disabled");
console.log("PASS cash-on-delivery, tax, duplicate-submit protection, tracking and cancellation");

const review = (await request("/api/reviews", 201, { method: "POST", data: {
  productSlug: product.slug, author: "Release reviewer", title: "A rating", body: "Test review", rating: 4,
} })).json;
assert.equal(review.verified, false);
assert.equal((await shop())[0].reviewCount, 1);
const po = (await admin("POST", { type: "erpPurchaseOrder", supplierName: "Test supplier", items: [
  { slug: product.slug, productId: product.id, qty: 3, unitCostCents: 10000 },
] }, 201)).json;
await Promise.all([admin("PATCH", { type: "receiveErpPo", id: po.id }), admin("PATCH", { type: "receiveErpPo", id: po.id })]);
assert.equal((await shop())[0].stock, 83, "Receiving the same purchase order must only add stock once");
await admin("PATCH", { type: "erpPurchaseOrder", id: po.id, status: "ordered" }, 409);
console.log("PASS public reviews are unverified and purchase order receiving applies once");

const enquiryFields = { company: "Test Buyer", contactName: "Test Buyer", email: "bulk-fixture@example.com", phone: "9876543210", type: "bulk", quantity: 25, city: "Tiruppur", country: "India" };
const submitEnquiry = (data, code) => request("/api/b2b", code, { method: "POST", data });
await submitEnquiry({ ...enquiryFields, quantity: 24 }, 400);
await submitEnquiry({ ...enquiryFields, targetPrice: "bad" }, 400);
const domestic = (await submitEnquiry(enquiryFields, 201)).json;
const foreign = (await submitEnquiry({ ...enquiryFields, country: "Canada", city: "Toronto", phone: "+14165550100" }, 201)).json;
assert.match(foreign.estimate, /freight and export/i);
const job = (await submitEnquiry({ ...enquiryFields, type: "jobwork", quantity: 50 }, 201)).json;
const data = (await admin("GET")).json;
const ref = data.b2bEnquiries.find((e) => e.enquiryNumber === domestic.enquiryNumber).id;
const exportRef = data.b2bEnquiries.find((e) => e.enquiryNumber === foreign.enquiryNumber);
assert.equal(exportRef.country, "Canada");
const convert = (id, qty, slug, code = 201) => admin("POST", { type: "b2bEnquiryToBulk", enquiryId: id, items: [{ slug, qty }] }, code);
await convert(ref, 25, "missing", "failure");
await convert(exportRef.id, 25, product.slug, "failure");
const [bulk, same] = await Promise.all([convert(ref, 25, product.slug), convert(ref, 25, product.slug)]);
assert.equal(bulk.json.id, same.json.id);
assert.equal(bulk.json.gstCents, 1260000); // ₹2,800 after 20% discount, then 18% GST
const bulkStatus = (status, code = 200) => admin("PATCH", { type: "bulkOrderStatus", id: bulk.json.id, status }, code);
await bulkStatus("dispatched", "failure");
await bulkStatus("confirmed");
await bulkStatus("ready");
await Promise.all([bulkStatus("dispatched"), bulkStatus("dispatched")]);
assert.equal((await shop())[0].stock, 58);
await bulkStatus("delivered");
await bulkStatus("ready", "failure");
const jobRef = data.b2bEnquiries.find((e) => e.enquiryNumber === job.enquiryNumber).id;
const jobCard = (await admin("POST", { type: "b2bEnquiryToJobWork", enquiryId: jobRef }, 201)).json;
await admin("PATCH", { type: "jobWorkStage", id: jobCard.id, stage: "completed" }, "failure");
await admin("PATCH", { type: "jobWorkStage", id: jobCard.id, stage: "sampling" });
console.log("PASS India and export enquiry intake, wholesale quote selection and tax, repeat dispatch, and job-work stage guard");

await request("/api/ops", 401);
const ops = (data, code = 200) => request("/api/ops", code, { method: "POST", admin: true, data });
await ops({ action: "saveGoogleScript", url: "https://example.com/exec", secret: "test-only" }, 400);
await ops({ action: "saveGoogleScript", url: "https://script.google.com/macros/s/ReleaseTest/exec" }, 400);
const queue = (await ops({ action: "processQueue" })).json;
assert.equal(queue.sent, 0);
assert.equal(queue.failed, 0);
assert.ok(queue.waitingForSetup >= 3);
const opsData = (await request("/api/ops", 200, { admin: true })).json;
assert.ok(opsData.notifications.some((n) => n.subject.includes("Enquiry received") && n.status === "queued" && n.attempts === 0));
const source = await readFile(new URL("../../google-apps-script/Code.gs", import.meta.url), "utf8");
let secret = "", mail = [];
const mock = {
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => secret }) },
  ContentService: { MimeType: { JSON: "json" }, createTextOutput: (value) => ({ setMimeType: () => JSON.parse(value) }) },
  MailApp: { sendEmail: (...args) => mail.push(args), getRemainingDailyQuota: () => 99 },
};
vm.createContext(mock);
vm.runInContext(source, mock);
const relay = (data) => mock.doPost({ postData: { contents: JSON.stringify({ to: "relay@example.com", subject: "Test", ...data }) } });
assert.match(relay({ secret: "" }).error, /EMAIL_SECRET is missing/);
secret = "local-test-secret";
assert.equal(relay({ secret: "wrong" }).ok, false);
assert.equal(relay({ secret, to: "first@example.com,second@example.com" }).ok, false);
assert.equal(relay({ secret }).ok, true);
assert.equal(mail.length, 1);
console.log("PASS Gmail relay contract (mock MailApp), admin setup validation, and honest queue status without live email");
