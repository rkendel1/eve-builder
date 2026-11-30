import { generateSpeech } from "ai";
import { gateway } from "@ai-sdk/gateway";
import { writeFileSync } from "node:fs";
const text = "We've all seen AI assistants added to applications. But I think there's a more interesting question.";
for (const [model, voice] of [["elevenlabs/eleven-v3", undefined], ["openai/tts-1-hd", "onyx"], ["microsoft/mai-voice-2.1", undefined]]) {
  try {
    const r = await generateSpeech({ model: gateway.speechModel(model), text, ...(voice ? { voice } : {}) });
    const f = `${model.replace("/", "_")}.${r.audio.format ?? "mp3"}`;
    writeFileSync(f, r.audio.uint8Array);
    console.log("ok", model, f, r.audio.uint8Array.length, r.audio.mediaType, JSON.stringify(r.warnings ?? []).slice(0, 200));
  } catch (e) { console.log("fail", model, String(e.message).slice(0, 300)); }
}
