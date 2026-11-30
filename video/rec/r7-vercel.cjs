// Segment 7: the live preview EVE deployed, in an ordinary browser window, so the address bar shows the real URL.
const { chromium } = require("playwright");
const { record, sleep } = require("./lib.cjs");
const fs = require("fs");
const V = __dirname + "/..";
const url = fs.readFileSync(V + "/deploy-url", "utf8").trim() + "/";
(async () => {
  fs.rmSync(__dirname + "/prof-vercel", { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(__dirname + "/prof-vercel", {
    headless: false, viewport: null, env: { ...process.env, DISPLAY: ":99" }, ignoreDefaultArgs: ["--enable-automation"],
    args: ["--window-position=0,0", "--window-size=1920,1080", "--start-maximized", "--force-device-scale-factor=2", "--disable-infobars", "--no-first-run", "--noerrdialogs", "--disable-features=Translate", "--test-type"],
  });
  const page = ctx.pages()[0] || (await ctx.newPage());
  await page.goto("about:blank");
  await sleep(1500);
  const r = record(V + "/clips/vercel.mp4");
  await sleep(1500); r.mark("blank");
  await page.goto(url, { waitUntil: "load" }); await page.mouse.click(1400, 800); r.mark("loaded");
  await sleep(16000); r.mark("end");
  await r.stop();
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 600)); process.exit(1); });
