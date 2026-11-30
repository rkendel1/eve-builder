import { generateSpeech, transcribe } from "ai";
import { gateway } from "@ai-sdk/gateway";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const dir = process.argv[2];
const segs = JSON.parse(readFileSync(`${dir}/narration.json`, "utf8"));
const only = process.argv.slice(3);
const run = async ([id, text]) => {
  if (only.length && !only.includes(id)) return;
  const f = `${dir}/vo/${id}.mp3`;
  if (!existsSync(f) || only.length) {
    const r = await generateSpeech({ model: gateway.speechModel("elevenlabs/eleven-v3"), text, voice: "nPczCjzI2devNBz1zQrb" });
    writeFileSync(f, r.audio.uint8Array);
  }
  const t = await transcribe({ model: gateway.transcriptionModel("openai/whisper-1"), audio: readFileSync(f) });
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().split(" ");
  const a = norm(text), b = norm(t.text);
  const missing = a.filter((w) => !b.includes(w));
  console.log(`${id}\t${missing.length ? "CHECK missing: " + missing.join(",") : "ok"}`);
};
for (let i = 0; i < segs.length; i += 5) await Promise.all(segs.slice(i, i + 5).map(run));
