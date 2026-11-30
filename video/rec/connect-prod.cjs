const { browser, sleep } = require("./lib.cjs");
const fs = require("fs");
const V = "/tmp/claude-0/-home-user/cafa3b79-c825-54e4-bb56-dbc8298dd03c/scratchpad/video";
const URL = "https://eve-builder.fly.dev";
(async () => {
  const { ctx, page } = await browser(V + "/rec/prof-prod-ada", true);
  await page.goto(URL + "/?as=ada");
  const side = page.locator("nav.sidebar");
  await side.getByText("launch-q1", { exact: true }).waitFor({ timeout: 90000 });
  await sleep(8000); // EVE joins when the owner's session opens the workspace
  await page.screenshot({ path: V + "/rec/prod1.png" });
  await side.getByText("Workspace settings").click();
  await sleep(4000);
  const btn = page.getByRole("button", { name: "Connect Meetings" });
  await btn.waitFor({ timeout: 30000 });
  await page.locator("select[aria-label='Room for requests from meetings']").selectOption({ label: "#launch-q1" });
  await btn.click();
  await page.locator(".ef-secret").waitFor({ timeout: 30000 });
  const vals = await page.locator(".ef-secret input").evaluateAll((els) => els.map((e) => e.value));
  fs.writeFileSync(V + "/prod-link.json", JSON.stringify({ token: vals[0], connectorGrant: vals[1] }), { mode: 0o600 });
  await page.getByRole("button", { name: "Done" }).click();
  await sleep(2000);
  await page.screenshot({ path: V + "/rec/prod2.png" });
  console.log("connected; values saved privately; grant prefix", vals[1].slice(0, 6));
  await ctx.close();
})().catch((e) => { console.error(String(e).slice(0, 800)); process.exit(1); });
