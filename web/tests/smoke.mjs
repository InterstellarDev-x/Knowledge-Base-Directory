import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(6500);
  let errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 160));
  });
  const url = process.env.SITE_URL || "http://localhost:4184/";
  const visit = async (route) => {
    await page.goto(url + "#/" + route);
    await page.waitForTimeout(130);
  };
  const click = async (text) =>
    page.getByText(text, { exact: true }).first().click();
  const size = async () =>
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      page.url(),
    );
  await visit("");
  await page.locator(".card .save").first().click();
  await click("Saved");
  assert.equal(await page.locator(".card").count(), 1);
  await click("Catalog");
  await page.locator(".search input").fill("TLS");
  await page.waitForSelector(".lesson");
  await page.locator(".lesson a").first().click();
  await page.waitForSelector("article");
  await click("Mark complete");
  await page.reload();
  await page.waitForSelector("article");
  assert.equal(await page.locator(".score").textContent(), "10 XP");
  for (let i = 0; i < 8; i++) {
    await visit("lab/" + i);
    await page.waitForSelector(".board");
    await size();
    const slide = (val, n = 0) =>
      page.locator("input[type=range]").nth(n).fill(String(val));
    switch (i) {
      case 0:
        await click("ACK");
        await click("SYN");
        await click("SYN-ACK");
        await click("ACK");
        break;
      case 1:
        await slide(5, 1);
        await slide(450);
        await page.waitForTimeout(1200);
        await click("Check answer");
        break;
      case 2:
        for (let n of [25, 35, 41, 37]) await click(String(n));
        break;
      case 3:
        await slide(100);
        await click("Check answer");
        break;
      case 4:
        await slide(26);
        await click("Check answer");
        break;
      case 6:
        await slide(4);
        await click("Check answer");
        break;
      case 7:
        await slide(5);
        await click("Check answer");
        break;
      case 5:
        await page.locator("input[type=checkbox]").check();
        await page.locator(".related button").nth(1).click();
        break;
      default:
        await click("Check answer");
    }
    assert.equal(
      await page.locator(".score").textContent(),
      10 + (i + 1) * 50 + " XP",
      i + " " + (await page.locator(".task").innerText()),
    );
    console.log("solved", i);
  }
  await visit("labs");
  await click("Algorithms");
  assert.equal(await page.locator(".card").count(), 7);
  const play = async (label) =>
    page
      .locator(".algorithm")
      .getByRole("button", { name: label, exact: true })
      .click();
  for (let k = 0; k < 6; k++) {
    await visit("lab/" + (8 + k));
    await page.waitForSelector(".algorithm");
    await size();
    for (let s = 0; s < 3; s++) {
      if (s) await page.locator(".shuffle").click();
      switch (k) {
        case 0:
          for (let n = 0; n < [4, 1, 3][s]; n++) await play("Slide right");
          await play("Check window");
          break;
        case 1:
          for (const direction of ["R", "RLRL", "RLR"][s])
            await play("Move " + direction);
          await play("Confirm pair");
          break;
        case 2: {
          const arr = [
            [4, 2, 5, 1, 3],
            [3, 5, 1, 4, 2],
            [5, 2, 4, 3, 1],
          ][s];
          for (let j = arr.length - 1; j > 0; j--)
            for (let i = 0; i < j; i++) {
              if (arr[i] > arr[i + 1]) {
                await play("Swap");
                [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
              } else await play("Keep");
            }
          break;
        }
        case 3:
          for (const a of ["+++---", "++!", "++-+--"][s])
            await play(a === "+" ? "Push" : a === "-" ? "Pop" : "Reject");
          break;
        case 4:
          for (const v of ["ABCDEFG", "EBFACDG", "CABFGDE"][s]) await play(v);
          break;
        case 5:
          for (const v of [
            [8, 12, 10],
            [8, 4, 2],
            [8, 4, 6],
          ][s])
            await play(String(v));
          break;
      }
      assert.match(
        await page.locator(".task p").innerText(),
        /Solved/,
        k + " input " + s,
      );
      assert.equal(
        await page.locator(".score").innerText(),
        460 + k * 50 + " XP",
      );
    }
    console.log("Solved all inputs", k + 8);
  }
  await visit("read/stack.md");
  await page.waitForSelector(".snippet .hljs-type");
  await size();
  const first = page.locator(".snippet").first();
  await first.getByRole("button", { name: "Wrap lines" }).click();
  await first.locator("pre.wrapped").waitFor();
  await first.getByRole("button", { name: "Copy" }).click();
  await first.getByText("Copied").waitFor();
  for (const [slug, count] of [
    ["ai-agents", 9],
    ["ai-engineering", 9],
    ["distributed-systems", 10],
  ]) {
    await visit(
      "read/" +
        encodeURIComponent("reading-lists/" + slug + "-reading-list.md"),
    );
    const map = page.locator(".roadmap");
    await map.waitFor();
    assert.equal(await map.locator(".topicBox").count(), count);
    assert.equal(await map.locator("button").count(), 0);
    assert.ok((await page.locator(".studyFigure.layout").count()) > 0);
    await size();
    await page.setViewportSize({ width: 1280, height: 900 });
    assert.ok(await map.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await visit("path/0");
  let links = await page
    .locator(".lesson a")
    .evaluateAll((ns) => ns.map((a) => a.href));
  let total = 0;
  for (const link of links) {
    await page.goto(link);
    await page.waitForTimeout(400);
    if (link === links.at(-1)) {
      for (const el of await page.locator("summary").all()) await el.click();
    }
    await page.waitForSelector(".diagram svg");
    await size();
    const n = await page.locator(".diagram svg").count();
    total += n;
    console.log("diagrams", n);
  }
  console.log("total", total, "errors", [...new Set(errors)]);
  assert.equal(total, 17);
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
