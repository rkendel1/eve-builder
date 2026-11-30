const { browser, sleep } = require("./lib.cjs");
(async () => { const { ctx, page } = await browser("/tmp/claude-0/-home-user/cafa3b79-c825-54e4-bb56-dbc8298dd03c/scratchpad/video/rec/prof"); await page.goto("http://localhost:3000/?as=ada"); await sleep(6000); await ctx.close(); })();
