import { generateSpeech } from "ai";
import { gateway } from "@ai-sdk/gateway";
import { writeFileSync } from "node:fs";
const text = "Multiplayer is built on FeltKit, our application development platform at Boundry. EVE coordinates the work, through AppPort capabilities.";
for (const [name, voice] of [["george", "JBFqnCBsd6RMkjVDRZzb"], ["brian", "nPczCjzI2devNBz1zQrb"], ["default", undefined]]) {
  try {
    const r = await generateSpeech({ model: gateway.speechModel("elevenlabs/eleven-v3"), text, ...(voice ? { voice } : {}) });
    writeFileSync(`v-${name}.mp3`, r.audio.uint8Array);
    console.log("ok", name, r.audio.uint8Array.length);
  } catch (e) { console.log("fail", name, String(e.message).slice(0, 200)); }
}
