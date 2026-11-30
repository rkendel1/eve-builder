# Video production assets (EVE across Multiplayer and Meetings)

Not application code. Kept here so a fresh session can rebuild or continue the submission video.

**Final cut:** `out/eve-one-org-v3-1080p.mp4` (5:04, 1080p), "One organization. Two applications. One EVE. Real work."
Built by `v3/edit3.mjs` from the 4K takes (`clips/*.mp4.marks.json` give the marks; the raw takes, ~200 MB, are not
committed), the cards in `pages/`, the celebration overlay `v3/overlay/celebrate.html`, and the voice-over `v3/vo/`
(script `v3/narration.json`). The `rec/r*.cjs` scripts recorded the takes against the live apps.

- `narration.json`: the first script (Multiplayer-only story), voiced in `vo/` (ElevenLabs eleven-v3, voice "Brian", via the AI Gateway; `tts-sdk/gen.mjs`; `tts-sdk/tr.mjs` transcribes for QA).
- `narration2.json`: the earlier draft (voiced in `vo/`, superseded by `v3/narration.json`) for "One organization. Two applications. One EVE. Real work." 
- `clips/t1.mp4`, `clips/t2.mp4`: 4K takes of Multiplayer (sample workspace tour; settings and adding a deploy target), with `*.marks.json` timestamps. Reusable for the opening.
- `pages/`: title, final and architecture cards (HTML, Inter / JetBrains Mono), rendered in kiosk Chromium.
- `rec/`: Playwright recording scripts (`lib.cjs`: kiosk Chromium on Xvfb :99 at 3840x2160 with device scale 2, ffmpeg x11grab 30 fps).
- `term/`: real terminal output (`npm create feltkit`, `feltkit dev`), tokens redacted.
- `dev*.sh`: local servers used for rehearsal (Multiplayer :3000, tasks app :3100, Meetings :3400). Keys come from the environment; no values here.

Secrets (Meetings tokens, connect values) were deliberately not committed.
