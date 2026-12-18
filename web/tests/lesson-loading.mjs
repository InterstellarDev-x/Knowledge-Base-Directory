import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  const url =
    (process.env.SITE_URL || "http://localhost:4184/") +
    "#/read/networking%2Fnetworking-5-system-design.md";
  let tries = 0;
  await page.route("**/networking-5-system-design-*.md", async (route) => {
    tries++;
    if (tries === 1) return; // Simulate an unresponsive edge.
    if (tries === 2)
      return route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><title>App shell</title>",
      });
    return route.continue();
  });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  const button = page.getByRole("button", { name: "Retry lesson" });
  await button.waitFor({ timeout: 15000 });
  assert.equal(tries, 1);
  await button.click();
  await button.waitFor();
  assert.equal(tries, 2);
  await button.click();
  await page
    .getByRole("heading", { name: "Networking — Part 5: System Design" })
    .waitFor();
  assert.equal(tries, 3);
  await page.locator(".diagram svg").nth(1).waitFor();
  console.log(
    "Stalled response, HTML fallback, successful retry and both diagrams passed.",
  );
} finally {
  await browser.close();
}
