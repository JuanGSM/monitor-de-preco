// Aplica db/schema.sql no banco apontado por DATABASE_URL (pode rodar quantas vezes quiser).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { urlParaPostgresJs } from "../lib/db.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Defina DATABASE_URL (veja .env.example).");
  process.exit(1);
}

const aqui = dirname(fileURLToPath(import.meta.url));
const arquivo = readFileSync(join(aqui, "..", "db", "schema.sql"), "utf8");
const sql = postgres(urlParaPostgresJs(url), { max: 1, onnotice: () => {} });

try {
  await sql.unsafe(arquivo);
  console.log("Schema aplicado com sucesso.");
} catch (e) {
  console.error("Falha ao aplicar o schema:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await sql.end();
}
