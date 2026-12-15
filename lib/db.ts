import postgres from "postgres";

declare global {
  var __sql: ReturnType<typeof postgres> | undefined;
}

/**
 * A connection string do Neon vem com `channel_binding=require` (exigência do psql/libpq).
 * O postgres.js enviaria esse parâmetro ao servidor como opção desconhecida, então ele sai da URL.
 */
export function urlParaPostgresJs(url: string): string {
  try {
    const u = new URL(url);
    u.searchParams.delete("channel_binding");
    return u.toString();
  } catch {
    return url; // formatos incomuns (ex.: socket local) seguem como estão
  }
}

/** Conexão preguiçosa: o build não precisa de banco, só as requisições. */
export function sql(): ReturnType<typeof postgres> {
  if (!globalThis.__sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL não configurada.");
    globalThis.__sql = postgres(urlParaPostgresJs(url), {
      max: 1,
      idle_timeout: 20,
      connect_timeout: 15,
      // O pooler do Neon (pgbouncer) não aceita prepared statements.
      prepare: false,
    });
  }
  return globalThis.__sql;
}
