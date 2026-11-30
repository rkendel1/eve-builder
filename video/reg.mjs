import { createClient } from "/home/user/meetings/node_modules/@feltdb/feltkit/dist/client/index.js";
import { readFileSync } from "node:fs";
const { connectorGrant } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const ada = createClient({ url: process.argv[3] ?? "http://localhost:3400", session: "bearer" }); await ada.signInAsDevUser("ada");
await ada.mutation({ name: "orgagents:register" }, { principalId: "eve", name: "EVE", purpose: "Runs work in isolated Linux machines and accepts it only from evidence.", operatedBy: "Northwind Labs, with Multiplayer", connector: "eve", connectorGrant });
console.log("registered"); process.exit(0);
