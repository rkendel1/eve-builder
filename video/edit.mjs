// The edit: one shot per narration line, from the verified takes (clips/i, m2, w2, e2) or a card (pages/*.png).
// A shot is retimed to its line's voice-over (+ PAD). Footage played faster than real time is labelled on screen.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";

const V = new URL(".", import.meta.url).pathname;
const PAD = 0.6;
const FONT = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf";
const narration = new Map(JSON.parse(readFileSync(V + "narration.json", "utf8")));
const dur = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());

// [line, source, from, to] (seconds in the source; a .png is a still).
const SHOTS = [
  ["m1c", "pages/title.png"],
  ["m1a", "clips/i.mp4", 1, 9],
  ["m1b", "clips/i.mp4", 9, 15],
  ["m2a", "pages/feltkit.png"], ["m2b", "pages/feltkit.png"], ["m2c", "pages/feltkit.png"],
  ["m3a", "clips/m2.mp4", 0, 11],
  ["m3b", "clips/m2.mp4", 11, 20.5],
  ["m3c", "clips/m2.mp4", 18, 24],
  ["m4a", "clips/m2.mp4", 23.5, 40],
  ["m4b", "clips/m2.mp4", 40, 50],
  ["m4c", "clips/m2.mp4", 50, 66],
  ["m5a", "clips/w2.mp4", 0, 9.5],
  ["m5b", "clips/w2.mp4", 9.5, 60],
  ["m5c", "clips/e2.mp4", 5, 22],
  ["m6a", "clips/e2.mp4", 20, 28.9],
  ["m6b", "clips/w2.mp4", 160, 176.5],
  ["m7a", "clips/w2.mp4", 176.5, 188],
  ["m7b", "clips/w2.mp4", 182, 188],
  ["m8a", "pages/arch.png"], ["m8b", "pages/arch.png"],
  ["m8c", "pages/final.png"], ["m8d", "pages/final.png"],
];

mkdirSync(V + "out/seg", { recursive: true });
const list = [];
const log = [];
for (const [i, [id, src, from, to]] of SHOTS.entries()) {
  const vo = V + `vo/${id}.mp3`;
  const T = dur(vo) + PAD;
  const out = V + `out/seg/${String(i).padStart(2, "0")}-${id}.mp4`;
  const args = ["-y", "-v", "error"];
  let vf;
  if (src.endsWith(".png")) {
    args.push("-loop", "1", "-t", String(T), "-i", V + src);
    vf = "scale=3840:2160,format=yuv420p,fps=30";
    log.push(`${id}\t${T.toFixed(1)}s\tstill ${src}`);
  } else {
    const len = to - from, speed = len / T;
    args.push("-ss", String(from), "-t", String(len), "-i", V + src);
    vf = `setpts=PTS/${speed.toFixed(4)},fps=30,scale=3840:2160,format=yuv420p,tpad=stop_mode=clone:stop_duration=1`;
    if (speed > 1.15) vf += `,drawtext=fontfile=${FONT}:text='Time-lapse ×${speed.toFixed(1)}':x=w-tw-60:y=h-th-60:fontsize=46:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=22`;
    log.push(`${id}\t${T.toFixed(1)}s\t${src} ${from}-${to}s at ×${speed.toFixed(2)}${speed > 1.15 ? " (labelled time-lapse)" : ""}`);
  }
  args.push("-i", vo, "-filter_complex", `[0:v]${vf}[v];[1:a]adelay=200|200,apad,aresample=48000[a]`, "-map", "[v]", "-map", "[a]", "-t", String(T), "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac", "-b:a", "192k", "-ac", "2", out);
  execFileSync("ffmpeg", args, { stdio: "inherit" });
  list.push(`file '${out}'`);
}
writeFileSync(V + "out/list.txt", list.join("\n") + "\n");
writeFileSync(V + "out/edl.txt", log.join("\n") + "\n");
execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", V + "out/list.txt", "-c", "copy", "-movflags", "+faststart", V + "out/eve-one-org-4k.mp4"], { stdio: "inherit" });
execFileSync("ffmpeg", ["-y", "-v", "error", "-i", V + "out/eve-one-org-4k.mp4", "-vf", "scale=1920:1080:flags=lanczos", "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", V + "out/eve-one-org-1080p.mp4"], { stdio: "inherit" });
console.log(log.join("\n"));
