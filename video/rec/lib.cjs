// Recording helpers: kiosk Chromium on Xvfb :99 (3840x2160, device scale 2), ffmpeg x11grab at 30 fps.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const fs = require("fs");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MEDIA = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"];

/** The visible, recorded browser (kiosk, full screen). persona: Meetings' demo persona for this profile. */
async function browser(dir, { fresh = true, persona } = {}) {
  if (fresh) fs.rmSync(dir, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(dir, {
    headless: false, viewport: null, env: { ...process.env, DISPLAY: ":99" }, permissions: ["camera", "microphone"],
    ignoreDefaultArgs: ["--enable-automation"],
    args: ["--kiosk", "--window-position=0,0", "--window-size=1920,1080", "--force-device-scale-factor=2", "--hide-scrollbars", "--disable-infobars", "--no-first-run", "--noerrdialogs", "--disable-features=Translate", ...MEDIA],
  });
  if (persona) await ctx.addInitScript((w) => { try { localStorage.setItem("demo:persona", w); } catch {} }, persona);
  const page = ctx.pages()[0] || (await ctx.newPage());
  return { ctx, page };
}

/** An unrecorded second participant (headless). */
async function offscreen(persona) {
  const b = await chromium.launch({ args: MEDIA });
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, permissions: ["camera", "microphone"] });
  await ctx.addInitScript((w) => { try { localStorage.setItem("demo:persona", w); } catch {} }, persona);
  return { b, page: await ctx.newPage() };
}

function record(out) {
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "x11grab", "-framerate", "30", "-video_size", "3840x2160", "-draw_mouse", "0", "-i", ":99", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p", out], { stdio: ["pipe", "inherit", "inherit"] });
  const t0 = Date.now();
  const marks = [];
  return {
    t: () => (Date.now() - t0) / 1000,
    mark(name) { marks.push([name, (Date.now() - t0) / 1000]); console.log("MARK", name, ((Date.now() - t0) / 1000).toFixed(2)); fs.writeFileSync(out + ".marks.json", JSON.stringify(marks, null, 1)); },
    async stop() { ff.stdin.write("q"); await new Promise((r) => ff.on("close", r)); fs.writeFileSync(out + ".marks.json", JSON.stringify(marks, null, 1)); },
  };
}

/** goto with retries: the sandbox's egress proxy drops a connection now and then. */
async function go(page, url) {
  for (let k = 0; k < 8; k++) { try { await page.goto(url, { waitUntil: "load", timeout: 45000 }); return; } catch (e) { await sleep(2500); } }
  throw new Error("could not load " + url);
}
async function type(page, locator, text, delay = 40) { await locator.click(); await page.keyboard.type(text, { delay }); }
const tab = (p, t) => p.locator("button", { hasText: new RegExp("^" + t) }).first().click();
async function say(p, text, delay) {
  const box = p.getByRole("textbox", { name: "Message" });
  if (delay) await type(p, box, text, delay); else await box.fill(text);
  await p.getByRole("button", { name: "Send", exact: true }).click();
}
module.exports = { browser, offscreen, record, go, sleep, type, tab, say };
