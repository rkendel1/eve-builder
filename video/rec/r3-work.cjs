// Segment 3: Multiplayer. Ada hands the meeting's request to EVE; FX works; EVE checks; deploy; Vercel; back to Meetings.
const { browser, record, go, sleep } = require("./lib.cjs");
const fs = require("fs");
const V = __dirname + "/..";
const meetingUrl = fs.readFileSync(V + "/meeting-url", "utf8").trim();
const code = meetingUrl.split("/").pop();
(async () => {
  const { ctx, page } = await browser(__dirname + "/prof-ada", { fresh: false, persona: "ada" });
  await go(page, "https://eve-builder.fly.dev/?as=ada");
  const side = page.locator("nav.sidebar");
  await side.getByText("launch-q1", { exact: true }).waitFor({ timeout: 90000 });
  await side.getByText("launch-q1", { exact: true }).click();
  await sleep(4000);
  // The request EVE posted from this meeting: its card names the meeting code.
  const card = page.locator(".ef-request, [class*=request], article, li").filter({ hasText: code }).last();
  const msg = page.getByText(`(${code})`).last();
  await msg.scrollIntoViewIfNeeded();
  await sleep(1500);
  const r = record(V + "/clips/w2.mp4");
  await sleep(3000); r.mark("request");
  const hand = page.getByRole("button", { name: "Hand it to EVE" }).last();
  await hand.scrollIntoViewIfNeeded(); await sleep(2500);
  await hand.click(); r.mark("handed");
  await sleep(3000);
  const show = page.getByRole("button", { name: /Show work/ }).last();
  await show.click().catch(() => {}); r.mark("show-work");
  const t0 = Date.now();
  let last = "", status = "";
  while (Date.now() - t0 < 16 * 60 * 1000) {
    await sleep(5000);
    const body = await page.locator("main").innerText().catch(() => "");
    const i = body.lastIndexOf(code);
    const s = body.slice(Math.max(0, i - 200), i + 6000);
    const m = s.match(/(\d+) s · (\d+) machines? · (\d+) tasks? · (\d+) checks? · (\d+) files?/);
    const counts = m ? m.slice(2).join("/") : "";
    if (counts && counts !== last) { r.mark("progress " + counts); last = counts; }
    status = (s.match(/EVE\s*\n?\s*(Running|Accomplished|Not accomplished|Stopped)/) || [])[1] || status;
    if (/Accomplished|Not accomplished|Stopped/.test(status)) break;
    await page.getByRole("button", { name: /Show work/ }).last().scrollIntoViewIfNeeded().catch(() => {});
  }
  r.mark("finished " + status);
  await sleep(4000);
  await page.mouse.wheel(0, 600); await sleep(4000); r.mark("report");
  fs.writeFileSync(V + "/w-final.txt", await page.locator("main").innerText());
  await side.getByText("Deployments").click(); await sleep(5000); r.mark("deployments");
  const link = page.locator("a[href*='vercel.app']").first();
  const href = await link.getAttribute("href").catch(() => null);
  fs.writeFileSync(V + "/deploy-url", href ?? "");
  await sleep(3000);
  if (href) { await go(page, href); await sleep(9000); r.mark("vercel"); }
  await go(page, meetingUrl + "/recap"); await sleep(7000); r.mark("meeting-back"); await page.getByText("Action items").first().scrollIntoViewIfNeeded().catch(() => {}); await sleep(5000); r.mark("evidence");
  fs.writeFileSync(V + "/m-back.txt", await page.locator("body").innerText());
  await sleep(6000); r.mark("end");
  await r.stop();
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 800)); process.exit(1); });
