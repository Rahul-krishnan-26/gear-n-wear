// Against a disposable local instance: TEST_ADMIN_PASSWORD=<local password> node tests/e2e/homepage-hero.http.mjs
import assert from "node:assert/strict";
const base = new URL(process.env.BASE || "http://127.0.0.1:3000");
assert.equal(base.hostname, "127.0.0.1", "Use a disposable local instance.");
assert.ok(process.env.TEST_ADMIN_PASSWORD);
const get = (path, opts) => fetch(new URL(path, base), opts);
const settings = "/api/admin";
const json = {"content-type": "application/json"};
const patch = (data, cookie) => get(settings, {
  method: "PATCH", headers: {...json, ...(cookie ? {cookie} : {})},
  body: JSON.stringify({type: "settings", ...data}),
});
assert.equal((await patch({heroTitle: "Unsigned edit"})).status, 401);
const login = await get("/api/admin-auth", {method: "POST", headers: json, body: JSON.stringify({password: process.env.TEST_ADMIN_PASSWORD})});
assert.equal(login.status, 200);
const cookie = login.headers.get("set-cookie").split(";")[0];
const admin = await get("/admin", {headers: {cookie}});
assert.equal(admin.status, 200);
assert.match(await admin.text(), /Revenue/);
assert.equal((await patch({heroTitle: ""}, cookie)).status, 400);
assert.equal((await patch({heroIntro: "x".repeat(241)}, cookie)).status, 400);
const custom = {heroTitle: "Designed in Tiruppur", heroAccent: "Built for every day.", heroIntro: "Heavyweight tees from Gear N Wear."};
const saved = await patch(custom, cookie);
assert.equal(saved.status, 200);
const previous = await saved.json();
for (const [key, value] of Object.entries(custom)) assert.equal(previous[key], value);
const homepage = await get("/");
assert.equal(homepage.status, 200);
const html = await homepage.text();
assert.match(html.match(/<h1\b[\s\S]*?<\/h1>/)?.[0] || "", /Designed in Tiruppur.*Built for every day/);
assert.match(html, /Heavyweight tees from Gear N Wear/);
assert.equal((await patch({heroAccent: "", heroIntro: ""}, cookie)).status, 200);
const updated = await (await get("/")).text();
assert.match(updated.match(/<h1\b[\s\S]*?<\/h1>/)?.[0] || "", /Designed in Tiruppur/);
assert.doesNotMatch(updated, /Built for every day|Heavyweight tees from Gear N Wear/);
console.log("PASS: admin login, unauthorized edit protection, validation, database persistence, homepage rendering and clearing optional copy.");
