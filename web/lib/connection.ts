/** Catches the usual paste mistakes, without ever repeating the value (it holds a password). */
export function databaseUrl(value: string | undefined): string {
  const url = value?.trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  if (!/^postgres(ql)?:\/\//.test(url)) {
    throw new Error(
      'DATABASE_URL must start with postgresql:// (remove any "psql" command, quotes or "DATABASE_URL=" around it)',
    );
  }
  return url;
}

/** True when the database works but `tell-meter load` has never run on it. */
export const isUnloaded = (e: unknown) => (e as { code?: string } | null)?.code === "42P01";
