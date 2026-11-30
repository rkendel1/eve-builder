# Video production assets (EVE across Multiplayer and Meetings)

Not application code. Kept here so a fresh session can continue the submission video.

- `narration.json`: the first script (Multiplayer-only story), voiced in `vo/` (ElevenLabs eleven-v3, voice "Brian", via the AI Gateway; `tts-sdk/gen.mjs`; `tts-sdk/tr.mjs` transcribes for QA).
- `narration2.json`: the current draft for "One organization. Two applications. One EVE. Real work." Not voiced yet: voice it after the deployed run, so every line matches what was recorded.
- `clips/t1.mp4`, `clips/t2.mp4`: 4K takes of Multiplayer (sample workspace tour; settings and adding a deploy target), with `*.marks.json` timestamps. Reusable for the opening.
- `pages/`: title, final and architecture cards (HTML, Inter / JetBrains Mono), rendered in kiosk Chromium.
- `rec/`: Playwright recording scripts (`lib.cjs`: kiosk Chromium on Xvfb :99 at 3840x2160 with device scale 2, ffmpeg x11grab 30 fps).
- `term/`: real terminal output (`npm create feltkit`, `feltkit dev`), tokens redacted.
- `dev*.sh`: local servers used for rehearsal (Multiplayer :3000, tasks app :3100, Meetings :3400). Keys come from the environment; no values here.

Secrets (Meetings tokens, connect values) were deliberately not committed.
