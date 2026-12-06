import { sql } from "drizzle-orm";
import type { Db } from "@/lib/db";

export interface SessionBaselineState {
  table: boolean;
  columns: boolean;
  sessionColumn: boolean;
  foreignKey: boolean;
  constraints: boolean;
  policy: boolean;
  rls: boolean;
}
export function assertSessionBaseline(state: SessionBaselineState) {
  const missing = Object.entries(state)
    .filter(([, valid]) => valid !== true)
    .map(([name]) => name);
  if (missing.length)
    throw new Error(
      `Academic-session baseline is incomplete (${missing.join(", ")}). No migration marker was written. Use normal migrations for a fresh database; reconcile a partially configured database before adoption.`,
    );
}

/** Operator-invoked adoption only; never called by app requests or automatic startup. */
export async function adoptSessionBaseline(
  db: Db,
  baseline: { hash: string; when: number },
  priorHashes: string[],
  apply = false,
) {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext('dos-academic-session-baseline'))`,
    );
    const registry = await tx.execute(
      sql`select to_regclass('drizzle.__drizzle_migrations') is not null as present`,
    );
    if (!registry[0]?.present)
      throw new Error(
        "Migration registry is missing. Run normal migrations for a fresh database; do not adopt an untracked database.",
      );
    const migrations = await tx.execute(
      sql`select hash from drizzle.__drizzle_migrations`,
    );
    const applied = new Set(migrations.map((row) => String(row.hash)));
    if (applied.has(baseline.hash)) return { alreadyApplied: true, applied: false };
    if (priorHashes.some((hash) => !applied.has(hash)))
      throw new Error(
        "Earlier migration hashes are missing or differ. Reconcile migration history before adopting this baseline.",
      );
    const rows = await tx.execute(sql`select
      to_regclass('public.academic_sessions') is not null as "table",
      (select count(*) = 8 from information_schema.columns where table_schema='public' and table_name='academic_sessions' and column_name in ('id','label','harmattan_start','harmattan_end','rain_start','rain_end','created_at','updated_at') and is_nullable='NO') as columns,
      exists(select 1 from information_schema.columns where table_schema='public' and table_name='courses' and column_name='session_id' and data_type='integer' and is_nullable='NO') as "sessionColumn",
      exists(select 1 from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=any(c.conkey) where c.contype='f' and c.conrelid=to_regclass('public.courses') and c.confrelid=to_regclass('public.academic_sessions') and a.attname='session_id' and c.convalidated) as "foreignKey",
      (select count(*) = 4 from pg_constraint where conrelid=to_regclass('public.academic_sessions') and convalidated and conname in ('academic_sessions_pkey','academic_sessions_label_key','academic_sessions_label_format','academic_sessions_dates_ordered')) as constraints,
      exists(select 1 from pg_policies where schemaname='public' and tablename='academic_sessions' and policyname='academic_sessions_deny_public' and cmd='ALL' and roles @> array['anon','authenticated']::name[] and qual='false' and with_check='false') as policy,
      exists(select 1 from pg_class where oid=to_regclass('public.academic_sessions') and relrowsecurity) as rls`);
    assertSessionBaseline(rows[0] as unknown as SessionBaselineState);
    if (apply)
      await tx.execute(
        sql`insert into drizzle.__drizzle_migrations (hash, created_at) values (${baseline.hash}, ${baseline.when})`,
      );
    return { alreadyApplied: false, applied: apply };
  });
}
