import { writeFileSync, mkdirSync } from "node:fs";
import { COMMAND_JSON_SCHEMA } from "./schema.js";
mkdirSync("schema", { recursive: true });
writeFileSync("schema/command.schema.json", JSON.stringify(COMMAND_JSON_SCHEMA, null, 2) + "\n");
console.log("schema/command.schema.json aggiornato");
