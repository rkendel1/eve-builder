const { browser, sleep } = require("./lib.cjs");
(async () => {
  const { ctx, page } = await browser(process.argv[2] + "/rec/prof-page", true);
  await page.goto("file://" + process.argv[3]); await sleep(5000);
  await page.screenshot({ path: process.argv[4] }); await ctx.close();
})();
