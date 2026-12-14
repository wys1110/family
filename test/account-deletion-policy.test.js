import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('only permanent users can submit and read their own immutable deletion request', async () => {
  const db = new PGlite();
  const a = '00000000-0000-4000-8000-000000000001';
  const b = '00000000-0000-4000-8000-000000000002';
  const table = 'public.family_account_deletion_requests';
  const read = () => db.query(`select * from ${table} order by user_id`);
  const insert = id => db.query(`insert into ${table} (user_id) values ($1) returning *`, [id]);
  const login = (sub, is_anonymous = false) => db.query(
    "select set_config('request.jwt.claims', $1, false)", [JSON.stringify({sub, is_anonymous})]);
  const denied = promise => expect(promise).rejects.toMatchObject({ code: '42501' });
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      create schema auth;
      grant usage on schema auth to authenticated;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${a}'), ('${b}');
      create function auth.jwt() returns jsonb language sql stable as $$
        select nullif(current_setting('request.jwt.claims', true), '')::jsonb;
      $$;
      create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid; $$;
    `);
    await db.exec(readFileSync('supabase/migrations/20261214004852_family_account_deletion_requests.sql', 'utf8'));
    await db.exec('set role anon');
    await denied(read());
    await denied(insert(a));
    await db.exec('set role authenticated');
    await denied(insert(a));
    await login(a, true);
    await denied(insert(a));
    await login(a);
    await denied(insert(b));
    await denied(db.query(`insert into ${table} values ($1, now())`, [a]));
    const { rows: receipt } = await insert(a);
    expect(receipt).toEqual([{user_id: a, created_at: expect.any(Date)}]);
    await denied(db.query(`update ${table} set created_at = now()`));
    await denied(db.query(`delete from ${table}`));
    await denied(db.query(`truncate ${table}`));
    await login(b);
    expect((await read()).rows).toEqual([]);
    await insert(b);
    expect((await read()).rows.map(r => r.user_id)).toEqual([b]);
    await login(a, true);
    expect((await read()).rows).toEqual([]);
    await login(a);
    await expect(insert(a)).rejects.toMatchObject({ code: '23505' });
    expect((await read()).rows).toEqual(receipt);
    await db.exec('set role service_role');
    await denied(read());
    await denied(insert(a));
    await db.exec('reset role');
    expect((await read()).rows.map(r => r.user_id)).toEqual([a, b]);
    expect((await db.query('select id from auth.users order by id')).rows).toEqual([{id:a}, {id:b}]);
  } finally {
    await db.close();
  }
}, 30000);
