const { browser, go, sleep } = require("./lib.cjs");
(async () => {
  const { ctx, page } = await browser(__dirname + "/prof-probe", { persona: "ada" });
  await go(page, "https://eve-builder.fly.dev/?as=ada");
  await sleep(10000);
  await page.screenshot({ path: __dirname + "/probe-mp.png" });
  await go(page, "https://meetings.fly.dev/");
  await sleep(6000);
  await page.screenshot({ path: __dirname + "/probe-m.png" });
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 500)); process.exit(1); });
