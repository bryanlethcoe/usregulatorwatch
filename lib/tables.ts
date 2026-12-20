import { cacheLife } from "next/cache";
import { hasDatabaseUrl, queryOne } from "@/lib/db";

export async function tableExists(tableName: string): Promise<boolean> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  if (!hasDatabaseUrl()) return false;
  if (!/^[a-z_][a-z0-9_]*$/.test(tableName)) return false;
  const row = await queryOne<{ present: boolean }>(
    `SELECT to_regclass($1) IS NOT NULL AS present`,
    [`public.${tableName}`],
  );
  return Boolean(row?.present);
}

export function isUndefinedTableError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "42P01",
  );
}
