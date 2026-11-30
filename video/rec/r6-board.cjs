// Segment 6: the workspace Board (grouped by request): the newest request's steps, then lane filters and another group.
const { browser, record, go, sleep } = require("./lib.cjs");
const V = __dirname + "/..";
(async () => {
  const { ctx, page } = await browser(__dirname + "/prof-ada", { fresh: false, persona: "ada" });
  await go(page, "https://eve-builder.fly.dev/?as=ada");
  const side = page.locator("nav.sidebar");
  await side.getByText("Board", { exact: true }).waitFor({ timeout: 90000 });
  await side.getByText("Board", { exact: true }).click();
  await page.locator("details.ef-group").first().waitFor({ timeout: 60000 });
  await sleep(5000);
  const body = page.locator(".foundry-body");
  const r = record(V + "/clips/board.mp4");
  await sleep(4000); r.mark("groups");
  for (let i = 0; i < 16; i++) { await body.evaluate((el) => el.scrollBy({ top: 150, behavior: "smooth" })); await sleep(1000); }
  r.mark("steps");
  await sleep(1500);
  await body.evaluate((el) => el.scrollTo({ top: 0, behavior: "smooth" })); await sleep(2500); r.mark("top");
  await page.getByRole("button", { name: /^unkernel \d/ }).click(); await sleep(4500); r.mark("filter-unkernel");
  const heads = page.locator("details.ef-group > summary");
  await heads.nth(0).click(); await sleep(1200);
  await heads.nth(1).click(); await sleep(4500); r.mark("second-group");
  await page.getByRole("button", { name: /^FX \d/ }).click(); await sleep(4500); r.mark("filter-fx");
  await page.getByRole("button", { name: /^All \d/ }).click(); await sleep(3000); r.mark("all");
  await r.stop();
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 800)); process.exit(1); });
