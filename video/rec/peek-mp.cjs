const { browser, sleep } = require("./lib.cjs");
const V = "/tmp/claude-0/-home-user/cafa3b79-c825-54e4-bb56-dbc8298dd03c/scratchpad/video";
(async () => {
  const { ctx, page } = await browser(V + "/rec/prof-ada");
  await page.goto("http://localhost:3000/?as=ada");
  const side = page.locator("nav.sidebar");
  await side.getByText("launch-q1", { exact: true }).click();
  await sleep(4000);
  await page.screenshot({ path: V + "/rec/p1.png" });
  const hand = page.getByRole("button", { name: "Hand it to EVE" });
  console.log("hand buttons", await hand.count());
  if (process.argv[2] === "hand" && await hand.count()) { await hand.first().click(); await sleep(8000); await page.getByRole("button", { name: /Show work/ }).last().click().catch(()=>{}); await sleep(3000); await page.screenshot({ path: V + "/rec/p2.png" }); }
  await ctx.close();
})().catch((e) => { console.error(e); process.exit(1); });
