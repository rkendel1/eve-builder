const { browser, record, sleep, type } = require("./lib.cjs");
const V = "/tmp/claude-0/-home-user/cafa3b79-c825-54e4-bb56-dbc8298dd03c/scratchpad/video";
(async () => {
  const { ctx, page } = await browser(V + "/rec/prof-ada", true);
  await page.goto("http://localhost:3000/?as=ada");
  await page.getByText("Open sample workspace").waitFor();
  await sleep(1500);
  const r = record(V + "/clips/t1.mp4");
  await sleep(2500); r.mark("onboard");
  await page.getByText("Open sample workspace").click();
  await page.getByRole("log", { name: "Messages" }).waitFor({ timeout: 60000 });
  await sleep(1200); r.mark("general");
  await page.screenshot({ path: V + "/rec/s1-general.png" });
  await sleep(5000);
  // thread
  const thr = page.locator(".thread-link, [class*=reply-count], button:has-text('repl')").first();
  if (await thr.count()) { await thr.click(); r.mark("thread"); await sleep(5000); await page.screenshot({ path: V + "/rec/s1-thread.png" }); }
  await page.getByRole("button", { name: /Members/ }).click(); r.mark("members"); await sleep(4000);
  await page.screenshot({ path: V + "/rec/s1-members.png" });
  const priv = page.locator("nav.sidebar").getByText(/🔒/).first();
  const chans = await page.locator("nav.sidebar button, nav.sidebar a, nav.sidebar li").allInnerTexts();
  console.log("SIDEBAR", JSON.stringify(chans));
  r.mark("end");
  await r.stop();
  await ctx.close();
})().catch((e) => { console.error(e); process.exit(1); });
