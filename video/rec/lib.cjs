const { chromium } = require("playwright");
const { spawn } = require("child_process");
const fs = require("fs");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function browser(dir, fresh) {
  if (fresh) fs.rmSync(dir, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(dir, { headless: false, viewport: null, ignoreDefaultArgs: ["--enable-automation"], args: ["--kiosk", "--window-position=0,0", "--window-size=1920,1080", "--force-device-scale-factor=2", "--hide-scrollbars", "--disable-infobars", "--no-first-run", "--noerrdialogs", "--disable-features=Translate"] });
  const page = ctx.pages()[0] || (await ctx.newPage());
  return { ctx, page };
}
function record(out) {
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "x11grab", "-framerate", "30", "-video_size", "3840x2160", "-draw_mouse", "0", "-i", ":99", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p", out], { stdio: ["pipe", "inherit", "inherit"] });
  const t0 = Date.now();
  const marks = [];
  return {
    mark(name) { marks.push([name, (Date.now() - t0) / 1000]); console.log("MARK", name, ((Date.now() - t0) / 1000).toFixed(2)); },
    async stop() { ff.stdin.write("q"); await new Promise((r) => ff.on("close", r)); fs.writeFileSync(out + ".marks.json", JSON.stringify(marks, null, 1)); },
  };
}
// Smooth, visible typing
async function type(page, sel, text, delay = 45) { await page.click(sel); await page.keyboard.type(text, { delay }); }
async function shot(page, f) { await page.screenshot({ path: f }); }
module.exports = { browser, record, sleep, type, shot };
