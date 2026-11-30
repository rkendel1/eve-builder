// Segment 1: Multiplayer, the workspace (channels, a thread, a DM, members), then the app switcher to Meetings.
const { browser, record, go, sleep } = require("./lib.cjs");
const V = __dirname + "/..";
(async () => {
  const { ctx, page } = await browser(__dirname + "/prof-ada", { fresh: false, persona: "ada" });
  await go(page, "https://eve-builder.fly.dev/?as=ada");
  const side = page.locator("nav.sidebar");
  await side.getByText("launch-q1", { exact: true }).waitFor({ timeout: 90000 });
  await side.getByText("launch-q1", { exact: true }).click();
  await sleep(2500);
  // Start at the team's own conversation, above today's requests.
  await page.locator("main").getByText("Maya Chen").first().scrollIntoViewIfNeeded().catch(() => {});
  await sleep(1500);
  const r = record(V + "/clips/i.mp4");
  await sleep(4000); r.mark("launch");
  const t = page.locator(".thread-link").first();
  if (await t.count()) { await t.click(); await sleep(4500); r.mark("thread"); }
  await side.getByText("design-crit", { exact: true }).click(); await sleep(3500); r.mark("private");
  await side.getByText("Maya Chen", { exact: true }).click(); await sleep(3500); r.mark("dm");
  await page.getByRole("button", { name: /Members/ }).first().click().catch(() => {}); await sleep(3500); r.mark("members");
  await side.getByText("launch-q1", { exact: true }).click(); await sleep(3000); r.mark("back");
  const sw = page.getByText("Meetings ↗").first();
  await sw.hover().catch(() => {}); await sleep(3000); r.mark("switcher");
  await r.stop();
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 800)); process.exit(1); });
