// Segment 4: the recorded run's evidence, in Multiplayer: the finished request's work (FX task, EVE's checks with exit
// codes and test counts, the deployment), then the Deployments page.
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
  await sleep(1500);
  const r = record(V + "/clips/e2.mp4");
  await sleep(2500); r.mark("card");
  await page.getByRole("button", { name: /Show work/ }).last().click(); await sleep(2500); r.mark("work");
  // Scroll the conversation slowly through the work: tasks, checks (command, exit code, output), deployment.
  const scroller = page.locator(".messages").first();
  for (let i = 0; i < 14; i++) { await scroller.evaluate((el) => el.scrollBy({ top: 140, behavior: "smooth" })); await sleep(900); }
  r.mark("scrolled");
  const text = await page.locator("main").innerText();
  fs.writeFileSync(V + "/e2-text.txt", text);
  await sleep(2500);
  await side.getByText("Deployments").click(); await sleep(6000); r.mark("deployments");
  await r.stop();
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 800)); process.exit(1); });
