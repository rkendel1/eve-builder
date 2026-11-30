// Segment 5: the recorded run's Board (each step with the parts it passed through: EVE, Fleet, unkernel, FX, FeltKit).
const { browser, record, go, sleep } = require("./lib.cjs");
const fs = require("fs");
const V = __dirname + "/..";
const code = fs.readFileSync(V + "/meeting-url", "utf8").trim().split("/").pop();
(async () => {
  const { ctx, page } = await browser(__dirname + "/prof-ada", { fresh: false, persona: "ada" });
  await go(page, "https://eve-builder.fly.dev/?as=ada");
  const side = page.locator("nav.sidebar");
  await side.getByText("launch-q1", { exact: true }).waitFor({ timeout: 90000 });
  await side.getByText("launch-q1", { exact: true }).click();
  await sleep(4000);
  await page.getByText(`(${code})`).last().scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: /Show work/ }).last().click(); await sleep(2000);
  await page.getByRole("button", { name: "Board" }).last().click().catch(() => page.getByText("Board", { exact: true }).last().click());
  await sleep(2500);
  const r = record(V + "/clips/b2.mp4");
  await sleep(3000); r.mark("board");
  const scroller = page.locator(".messages").first();
  for (let i = 0; i < 26; i++) { await scroller.evaluate((el) => el.scrollBy({ top: 110, behavior: "smooth" })); await sleep(1100); }
  r.mark("scrolled");
  fs.writeFileSync(V + "/b2-text.txt", await page.locator("main").innerText());
  await sleep(2000);
  await r.stop();
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 800)); process.exit(1); });
