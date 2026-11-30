// Edit v3: sections of recorded footage (or cards), each line of narration placed on the moment it describes.
// Footage plays at real speed; when a line needs longer than the footage gives it, the frame holds (never slowed).
// One labelled time-lapse (the FX worker running). Sections cross-fade (0.5 s, picture and sound).
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";

const V = new URL("..", import.meta.url).pathname;
const O = V + "v3/out/";
const W = 1920, H = 1080, FPS = 30, XF = 0.5, LEAD = 0.7, TAIL = 0.9, GAP = 0.35;
const FONT = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf";
mkdirSync(O + "parts", { recursive: true });
const sh = (args) => execFileSync("ffmpeg", ["-y", "-v", "error", ...args], { stdio: "inherit" });
const dur = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());
const vo = (id) => V + `v3/vo/${id}.mp3`;
const ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-r", String(FPS)];

// still: a card; clip: [src, from, to] with lines at source marks; speed: a labelled time-lapse factor.
const SECTIONS = [
  { name: "title", still: "pages/title.png", lines: ["n01"] },
  { name: "intro", clip: ["clips/i.mp4", 1, 15], lines: [["n02", 1.2], ["n03", 9]] },
  { name: "meeting", clip: ["clips/m2.mp4", 0, 66], lines: [["n04", 1], ["n05", 19.6], ["n06", 31], ["n07", 46.8], ["n08", 53]] },
  { name: "handover", clip: ["clips/w2.mp4", 0, 9.5], lines: [["n09", 0.5]] },
  { name: "fxcard", still: "pages/fx.png", lines: ["n10", "n11"] },
  { name: "fxrun", clip: ["clips/w2.mp4", 9.5, 60], speed: 3, lines: [["n12", 9.6]] },
  { name: "verify", clip: ["clips/e2.mp4", 5, 22], lines: [["n13", 5.1]] },
  { name: "board", clip: ["clips/board.mp4", 0, 10.5], lines: [["n14", 1]] },
  { name: "deploy", clip: ["clips/board.mp4", 10.5, 17], lines: [["n16", 10.6], ["n17a", 16.9]] },
  { name: "live", clip: ["clips/vercel.mp4", 2.9, 13.4], lines: [["n17c", 3.6]], overlay: "v3/overlay/frames" },
  { name: "back", clip: ["clips/w2.mp4", 176.5, 188], lines: [["n18", 177]] },
  { name: "groups", clip: ["clips/board.mp4", 31.2, 49.2], lines: [["n15", 31.4]] },
  { name: "diff", still: "pages/diff.png", lines: ["n19", "n20"] },
  { name: "feltkit", still: "pages/feltkit.png", lines: ["n21"] },
  { name: "arch", still: "pages/arch.png", lines: ["n22"] },
  { name: "final", still: "pages/final.png", lines: ["n23"] },
];

const scale = `scale=${W}:${H}:flags=lanczos,setsar=1,fps=${FPS},format=yuv420p`;
const edl = [];
const sections = [];
for (const [si, s] of SECTIONS.entries()) {
  const out = O + `${String(si).padStart(2, "0")}-${s.name}.mp4`;
  const placed = []; // [id, start] in section time
  let length;
  if (s.still) {
    let t = LEAD;
    for (const id of s.lines) { placed.push([id, t]); t += dur(vo(id)) + GAP; }
    length = t - GAP + TAIL;
    const frames = Math.round(length * FPS);
    sh(["-loop", "1", "-i", V + s.still, "-vf", `scale=${W * 2}:${H * 2},zoompan=z='1+0.035*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=${FPS},format=yuv420p`, "-frames:v", String(frames), ...ENC, "-an", out + ".v.mp4"]);
    edl.push(`${s.name}\tcard ${s.still}\t${length.toFixed(1)}s`);
  } else {
    const [src, from, to] = s.clip;
    const k = s.speed ?? 1;
    // Pieces: play [a,b] of the source, or hold the frame at a for d seconds.
    const pieces = [];
    let pos = from, t = 0, busyUntil = 0;
    for (const [id, mark] of s.lines) {
      if (mark > pos) { pieces.push({ play: [pos, mark] }); t += (mark - pos) / k; pos = mark; }
      const start = Math.max(t, s.lines.indexOf(s.lines.find((l) => l[0] === id)) === 0 ? Math.max(t, LEAD) : t);
      if (busyUntil > start) { pieces.push({ hold: [pos, busyUntil - start] }); t += busyUntil - start; }
      if (t < LEAD && placed.length === 0) { pieces.push({ hold: [pos, LEAD - t] }); t = LEAD; }
      placed.push([id, t]);
      busyUntil = t + dur(vo(id)) + GAP;
    }
    if (to > pos) { pieces.push({ play: [pos, to] }); t += (to - pos) / k; pos = to; }
    const need = busyUntil - GAP + TAIL;
    if (need > t) { pieces.push({ hold: [Math.min(pos, to - 0.05), need - t] }); t = need; }
    length = t;
    const files = [];
    for (const [pi, p] of pieces.entries()) {
      const f = out + `.p${pi}.mp4`;
      if (p.play) {
        const [a, b] = p.play;
        let vf = `setpts=(PTS-STARTPTS)/${k},${scale}`;
        if (k > 1) vf += `,drawtext=fontfile=${FONT}:text='Time-lapse ×${k}':x=w-tw-36:y=h-th-36:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=12`;
        sh(["-ss", String(a), "-t", String(b - a), "-i", V + src, "-vf", vf, ...ENC, "-an", f]);
      } else {
        const [a, d] = p.hold;
        sh(["-ss", String(a), "-i", V + src, "-frames:v", "1", "-update", "1", out + `.p${pi}.png`]);
        sh(["-loop", "1", "-t", String(d), "-i", out + `.p${pi}.png`, "-vf", scale, ...ENC, "-an", f]);
      }
      files.push(`file '${f}'`);
    }
    writeFileSync(out + ".list", files.join("\n") + "\n");
    sh(["-f", "concat", "-safe", "0", "-i", out + ".list", ...ENC, "-an", out + ".v.mp4"]);
    const holds = pieces.filter((p) => p.hold).reduce((a, p) => a + p.hold[1], 0);
    edl.push(`${s.name}\t${src} ${from}-${to}s${k > 1 ? ` time-lapse ×${k} (labelled)` : " real speed"}\t${length.toFixed(1)}s (frame held ${holds.toFixed(1)}s)`);
  }
  if (s.overlay) {
    sh(["-i", out + ".v.mp4", "-framerate", String(FPS), "-i", V + s.overlay + "/%05d.png", "-filter_complex", "[0:v][1:v]overlay=0:0:eof_action=pass:format=auto,format=yuv420p", ...ENC, "-an", out + ".o.mp4"]);
    execFileSync("mv", [out + ".o.mp4", out + ".v.mp4"]);
    edl.push("\toverlay " + s.overlay + " (celebration, URL, journey)");
  }
  // Sound: each line at its place, mixed without level changes, padded to the section.
  const inputs = placed.flatMap(([id]) => ["-i", vo(id)]);
  const delays = placed.map(([id, t], i) => `[${i + 1}:a]aresample=48000,adelay=${Math.round(t * 1000)}|${Math.round(t * 1000)}[a${i}]`).join(";");
  const mix = `${placed.map((_, i) => `[a${i}]`).join("")}amix=inputs=${placed.length}:normalize=0:dropout_transition=0,apad,atrim=0:${length.toFixed(3)}[a]`;
  sh(["-i", out + ".v.mp4", ...inputs, "-filter_complex", `${delays};${mix}`, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ac", "2", "-t", length.toFixed(3), out]);
  for (const [id, t] of placed) edl.push(`\t${id} at ${t.toFixed(1)}s`);
  sections.push({ file: out, length });
}

// Cross-fade the sections (picture and sound).
const args = sections.flatMap((s) => ["-i", s.file]);
let fv = "", fa = "", lastV = "[0:v]", lastA = "[0:a]", acc = sections[0].length;
for (let i = 1; i < sections.length; i++) {
  const off = acc - XF;
  fv += `${lastV}[${i}:v]xfade=transition=fade:duration=${XF}:offset=${off.toFixed(3)}[v${i}];`;
  fa += `${lastA}[${i}:a]acrossfade=d=${XF}:c1=tri:c2=tri[a${i}];`;
  lastV = `[v${i}]`; lastA = `[a${i}]`;
  acc = off + sections[i].length;
}
sh([...args, "-filter_complex", (fv + fa).replace(/;$/, ""), "-map", lastV, "-map", lastA, ...ENC, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", O + "eve-one-org-v3-1080p.mp4"]);
writeFileSync(O + "edl.txt", edl.join("\n") + `\ntotal\t${acc.toFixed(1)}s\n`);
console.log(edl.join("\n"), `\ntotal ${acc.toFixed(1)}s`);
