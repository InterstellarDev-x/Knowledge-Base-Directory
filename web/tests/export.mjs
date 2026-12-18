import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, basename } from "node:path";
import { pathToFileURL } from "node:url";
const dir = await mkdtemp(join(tmpdir(), "stackwise-export-"));
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(8000);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    }),
  );
  const offline = await browser.newPage();
  await offline.context().setOffline(true);
  const errors = [];
  for (const p of [page, offline])
    p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  async function download(name) {
    const [d] = await Promise.all([
      page.waitForEvent("download"),
      click("Download " + name),
    ]);
    const file = join(dir, d.suggestedFilename());
    await d.saveAs(file);
    return file;
  }
  for (const [file, selector] of [
    ["networking/networking-5-system-design.md", ".diagram svg"],
    ["stack.md", ".hljs-type"],
    ["reading-lists/ai-agents-reading-list.md", ".roadmap"],
    ["networking/networking-7-interview-scenarios.md", "details[open]"],
  ]) {
    const source = await readFile(join("..", file), "utf8");
    await page.goto(
      (process.env.SITE_URL || "http://localhost:4184/") +
        "#/read/" +
        encodeURIComponent(file),
    );
    await page.locator("article h1").first().waitFor();
    const trigger = page.locator(".exportTrigger");
    const before = await trigger.boundingBox();
    await page.evaluate(() => window.scrollBy(0, 600));
    assert.deepEqual(await trigger.boundingBox(), before);
    await click("Export");
    const modal = page.getByRole("group", { name: "Export chapter" });
    await modal.waitFor();
    await click("Close export");
    await modal.waitFor({ state: "hidden" });
    await click("Export");
    await page.mouse.click(10, 100);
    await modal.waitFor({ state: "hidden" });
    await click("Export");
    await modal.waitFor();
    assert.ok(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth));
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await click("Copy Markdown");
    assert.equal(
      await page.evaluate(() =>
        window.copied === undefined ? false : window.copied.length,
      ),
      source.length,
    );
    assert.ok(await page.evaluate((s) => window.copied === s, source));
    const md = await download("Markdown");
    assert.equal(basename(md), basename(file));
    assert.ok((await readFile(md, "utf8")) === source);
    const html = await download("HTML");
    assert.equal(basename(html), basename(file, ".md") + ".html");
    await offline.goto(pathToFileURL(html).href);
    await offline.locator(selector).first().waitFor();
    assert.equal(await offline.locator("button,script,nav,aside").count(), 0);
    if (file.startsWith("networking/"))
      assert.equal(await offline.locator(".diagram svg").count(), 2);
    if (file === "stack.md")
      assert.ok(
        (await offline.locator('a[href^="#"]').count()) > 0 ||
          !source.includes("](#"),
      );
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "hidden" });
    console.log("Verified", file);
  }
  await page.evaluate(
    () =>
      (navigator.clipboard.writeText = async () => {
        throw Error("unavailable");
      }),
  );
  await click("Export");
  await click("Copy Markdown");
  await page.getByLabel("Chapter Markdown").waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await rm(dir, { recursive: true, force: true });
}
