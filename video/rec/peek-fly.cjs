const { browser, sleep } = require("./lib.cjs");
const V = "/tmp/claude-0/-home-user/cafa3b79-c825-54e4-bb56-dbc8298dd03c/scratchpad/video";
(async () => {
  const { ctx, page } = await browser(V + "/rec/prof-fly", true);
  await page.goto(process.argv[2]);
  await sleep(12000);
  await page.screenshot({ path: V + "/rec/fly1.png" });
  console.log(await page.title(), page.url());
  await ctx.close();
})().catch((e) => { console.error(e); process.exit(1); });
