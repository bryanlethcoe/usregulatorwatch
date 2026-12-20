import { Pool, type QueryResultRow } from "pg";

const globalForPg = globalThis as unknown as { urwPool?: Pool };

export function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

function getPool(): Pool {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL is not set");
  }
  if (!globalForPg.urwPool) {
    globalForPg.urwPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      allowExitOnIdle: true,
    });
  }
  return globalForPg.urwPool;
}

export async function query<T extends QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (!hasDatabaseUrl()) {
    return [];
  }
  const result = await getPool().query<T>(text, params);
  return result.rows;
}

export async function queryOne<T extends QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export class QueryTimeoutError extends Error {
  constructor(message = "Database query timed out") {
    super(message);
    this.name = "QueryTimeoutError";
  }
}

export function isQueryTimeout(error: unknown): boolean {
  if (error instanceof QueryTimeoutError) return true;
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "57014",
  );
}

export async function queryTimed<T extends QueryResultRow>(
  text: string,
  params: unknown[] = [],
  timeoutMs = 8_000,
): Promise<T[]> {
  if (!hasDatabaseUrl()) {
    return [];
  }
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(`SET LOCAL statement_timeout = ${Math.max(1, Math.floor(timeoutMs))}`);
    const result = await client.query<T>(text, params);
    await client.query("COMMIT");
    return result.rows;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Connection may already be closed after a timeout.
    }
    if (isQueryTimeout(error)) {
      throw new QueryTimeoutError();
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function queryTimedOne<T extends QueryResultRow>(
  text: string,
  params: unknown[] = [],
  timeoutMs = 8_000,
): Promise<T | null> {
  const rows = await queryTimed<T>(text, params, timeoutMs);
  return rows[0] ?? null;
}

export async function runWithTimeout<T>(
  work: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (isQueryTimeout(error)) return { ok: false };
    throw error;
  }
}
