// Run against a disposable local Gear N Wear database and app.
// Install playwright separately, copy this file alongside that installation,
// then run: TEST_ADMIN_PASSWORD=<local password> node homepage-hero.e2e.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.env.BASE || "http://127.0.0.1:3000");
assert.equal(base.hostname, "127.0.0.1", "This test must not write to a live storefront.");
assert.ok(process.env.TEST_ADMIN_PASSWORD, "Set TEST_ADMIN_PASSWORD for the local test app.");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--no-sandbox"] });
try {
  const context = await browser.newContext();
  await context.route("**/*", (route) => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const apiUrl = new URL("/api/admin", base).href;
  const save = (data) => context.request.patch(apiUrl, { data: { type: "settings", ...data } });

  assert.equal((await save({ heroTitle: "Unauthorized edit" })).status(), 401);
  await page.goto(new URL("/admin", base).href, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Password", { exact: true }).fill(process.env.TEST_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.locator('aside nav[aria-label="Admin sections"]').getByRole("button", { name: /Storefront/ }).click();
  const title = page.getByRole("textbox", { name: "Homepage headline", exact: true });
  const accent = page.getByRole("textbox", { name: /Headline second line/ });
  const intro = page.getByRole("textbox", { name: /Homepage intro/ });
  const initial = { heroTitle: await title.inputValue(), heroAccent: await accent.inputValue(), heroIntro: await intro.inputValue() };

  try {
    assert.equal((await save({ heroTitle: "" })).status(), 400);
    assert.equal((await save({ heroIntro: "x".repeat(241) })).status(), 400);
    await title.fill("Designed in Tiruppur");
    await accent.fill("Built for every day.");
    await intro.fill("Heavyweight tees from Gear N Wear.");
    const saved = page.waitForResponse((r) => r.url() === apiUrl && r.request().method() === "PATCH");
    await page.getByRole("button", { name: "Save storefront settings" }).click();
    assert.equal((await saved).status(), 200);

    const shop = await context.newPage();
    for (const width of [1440, 390]) {
      await shop.setViewportSize({ width, height: 844 });
      await shop.goto(base.href, { waitUntil: "domcontentloaded" });
      const hero = shop.locator("h1").filter({ hasText: "Designed in Tiruppur" });
      await hero.waitFor();
      assert.match(await hero.innerText(), /Built for every day/);
      assert.ok(await shop.getByText("Heavyweight tees from Gear N Wear.", { exact: true }).isVisible());
      assert.ok(await hero.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "Headline fits");
    }

    assert.equal((await save({ heroAccent: "", heroIntro: "" })).status(), 200);
    await shop.reload({ waitUntil: "domcontentloaded" });
    assert.equal((await shop.locator("h1").innerText()).trim(), "Designed in Tiruppur");
    assert.equal(await shop.getByText("Heavyweight tees from Gear N Wear.", { exact: true }).count(), 0);
    console.log("PASS: admin login and authorization, input validation, saved homepage copy at desktop and mobile sizes, and optional text removal.");
  } finally {
    assert.equal((await save(initial)).status(), 200);
  }
} finally {
  await browser.close();
}
