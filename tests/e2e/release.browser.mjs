// Standalone Chromium smoke test. Run after release.http.mjs against the same local fixtures.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = new URL(process.env.BASE || "http://127.0.0.1:3000");
assert.equal(base.hostname, "127.0.0.1");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--no-sandbox"] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route("**/*", (route) => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const visit = (path) => page.goto(new URL(path, base).href, { waitUntil: "domcontentloaded" });
  await visit("/");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.locator("#store-mobile-navigation").getByRole("link", { name: "Shop All", exact: true }).click();
  await page.waitForURL(/\/shop$/);
  await page.getByRole("link", { name: "Release test heavyweight tee", exact: true }).first().click();
  await page.waitForURL(/\/product\/release-test-tee$/);
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: "Buy It Now", exact: true }).click();
  await page.waitForURL(/\/checkout$/);
  await page.getByText("Release test heavyweight tee", { exact: true }).first().waitFor();
  await visit("/bulk");
  await page.getByLabel(/Destination country/).fill("Canada");
  await page.getByText("International quote", { exact: true }).waitFor();
  assert.equal(await page.getByText("Indicative estimate", { exact: true }).count(), 0);
  console.log("PASS mobile navigation, product selection, Buy It Now and international quote screen");
} finally {
  await browser.close();
}
