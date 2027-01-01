import { Pool, type QueryResult, type QueryResultRow } from "pg";

declare global {
  var __jcPgPool: Pool | undefined;
}

function getPool(): Pool {
  if (!globalThis.__jcPgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL belum dikonfigurasi.");
    }
    globalThis.__jcPgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30000,
    });
  }
  return globalThis.__jcPgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}
