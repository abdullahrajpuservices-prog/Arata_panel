import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import schemaSql from '../migrations/20261126000001_foundation_schema.sql?raw';
import seedSql from '../migrations/20261126000002_default_content.sql?raw';

const PRIVATE_TABLES = [
  'private_settings',
  'login_attempts',
  'member_private',
  'audit_log',
  'quizzes',
  'quiz_questions',
  'quiz_attempts',
  'applications',
] as const;

const VISITOR_TABLES = [
  'settings',
  'roles',
  'member_roles',
  'members',
  'stats_library',
  'stat_sets',
  'member_stats',
  'result_fields',
  'results',
  'grade_config',
  'wars',
  'war_participants',
  'achievements',
  'member_achievements',
  'avatar_cache',
] as const;

describe('Postgres RLS and role privilege isolation', () => {
  let db: PGlite;
  let activeMemberId = '';
  let deletedMemberId = '';

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      do $$
      begin
        if not exists (select 1 from pg_roles where rolname = 'anon') then
          create role anon nologin;
        end if;
        if not exists (select 1 from pg_roles where rolname = 'authenticated') then
          create role authenticated nologin;
        end if;
        if not exists (select 1 from pg_roles where rolname = 'service_role') then
          create role service_role nologin bypassrls;
        end if;
      end
      $$;
      grant usage on schema public to anon, authenticated, service_role;
    `);
    await db.exec(schemaSql);
    await db.exec(seedSql);

    await db.exec(`
      insert into public.private_settings (key, value)
      values ('admin_credential', '{"hashBase64":"x","saltBase64":"y","iterations":210000,"mustChangePassword":false}'::jsonb);

      insert into public.login_attempts (ip_hash, display_name)
      values ('${'a'.repeat(64)}', 'Tester');

      insert into public.audit_log (actor, tier, action, entity, via_master_key)
      values ('Tester', 'admin', 'auth.login', 'session', false);

      insert into public.applications (roblox_username, discord_tag, reason, availability)
      values ('ApplicantOne', 'app#0001', 'Joining clan', 'Evenings');
    `);

    const activeInsert = await db.query<{ id: string }>(`
      insert into public.members (display_name, roblox_username, status)
      values ('ActiveBlade', 'ActiveBlade_1', 'Active')
      returning id;
    `);
    activeMemberId = activeInsert.rows[0]?.id ?? '';

    const deletedInsert = await db.query<{ id: string }>(`
      insert into public.members (display_name, roblox_username, status, deleted_at)
      values ('GhostBlade', 'GhostBlade_1', 'Retired', now())
      returning id;
    `);
    deletedMemberId = deletedInsert.rows[0]?.id ?? '';

    await db.query(
      `insert into public.member_private (member_id, discord_tag, notes) values ($1, 'secret#1234', 'private note');`,
      [activeMemberId],
    );

    const fieldRow = await db.query<{ id: string }>(
      `select id from public.result_fields where name = 'Fights won' limit 1;`,
    );
    const fieldId = fieldRow.rows[0]?.id ?? '';
    await db.query(
      `insert into public.results (member_id, field_id, period_key, value_numeric) values ($1, $2, '2026-W48', 15);`,
      [activeMemberId, fieldId],
    );

    const quizRow = await db.query<{ id: string }>(
      `insert into public.quizzes (title, published) values ('Clan Basics', true) returning id;`,
    );
    const quizId = quizRow.rows[0]?.id ?? '';
    await db.query(
      `insert into public.quiz_questions (quiz_id, question_type, prompt, options, correct_option_index)
       values ($1, 'true_false', 'Are rules enforced?', '["True","False"]'::jsonb, 0);`,
      [quizId],
    );
  });

  afterAll(async () => {
    await db.close();
  });

  it('enables RLS on every table in public schema', async () => {
    const result = await db.query<{ relname: string; relrowsecurity: boolean }>(`
      select c.relname, c.relrowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
      order by c.relname;
    `);

    const expectedTables = [...PRIVATE_TABLES, ...VISITOR_TABLES].sort();
    const actualTables = result.rows.map((row) => row.relname).sort();
    expect(actualTables).toEqual(expectedTables);
    expect(result.rows.every((row) => row.relrowsecurity)).toBe(true);
  });

  async function queryAsRole(role: 'anon' | 'authenticated', sql: string) {
    return db.transaction(async (tx) => {
      await tx.exec(`set local role ${role}; savepoint test_sp;`);
      try {
        const res = await tx.query(sql);
        await tx.exec('release savepoint test_sp;');
        return res;
      } catch (error) {
        await tx.exec('rollback to savepoint test_sp;');
        throw error;
      }
    });
  }

  it('denies anon and authenticated from reading any private table', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      for (const table of PRIVATE_TABLES) {
        await expect(queryAsRole(role, `select * from public.${table};`)).rejects.toThrow();
      }
    }
  });

  it('enforces visitor_visibility settings and hides soft-deleted members from anon', async () => {
    await db.transaction(async (tx) => {
      await tx.exec('set local role anon;');
      const members = await tx.query<{ id: string; display_name: string }>(
        'select id, display_name from public.members;',
      );
      expect(members.rows.map((r) => r.id)).toEqual([activeMemberId]);
      expect(members.rows.map((r) => r.id)).not.toContain(deletedMemberId);

      const hiddenResults = await tx.query('select id from public.results;');
      expect(hiddenResults.rows).toHaveLength(0);

      const visibleStats = await tx.query('select name from public.stats_library;');
      expect(visibleStats.rows).toHaveLength(7);
    });

    await db.exec(`
      update public.settings
      set value = jsonb_set(jsonb_set(value, '{results}', 'true'), '{roster}', 'false')
      where key = 'visitor_visibility';
    `);

    await db.transaction(async (tx) => {
      await tx.exec('set local role anon;');
      const hiddenMembers = await tx.query('select id from public.members;');
      expect(hiddenMembers.rows).toHaveLength(0);

      const visibleResults = await tx.query('select value_numeric from public.results;');
      expect(visibleResults.rows).toHaveLength(1);
    });
  });

  it('forbids anon and authenticated from inserting, updating, or deleting any table', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      await expect(
        queryAsRole(
          role,
          `insert into public.settings (key, value) values ('hacked', 'true'::jsonb);`,
        ),
      ).rejects.toThrow();

      await expect(
        queryAsRole(
          role,
          `update public.settings set value = '99'::jsonb where key = 'stat_axis_max';`,
        ),
      ).rejects.toThrow();

      await expect(queryAsRole(role, `delete from public.stats_library;`)).rejects.toThrow();
    }
  });
});
