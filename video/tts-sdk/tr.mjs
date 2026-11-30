import { transcribe } from "ai";
import { gateway } from "@ai-sdk/gateway";
import { readFileSync } from "node:fs";
for (const f of process.argv.slice(3)) {
  const r = await transcribe({ model: gateway.transcriptionModel(process.argv[2]), audio: readFileSync(f) });
  console.log(f, "→", r.text);
}
