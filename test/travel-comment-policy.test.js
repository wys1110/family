import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = path => readFileSync(path, 'utf8');

test('trip and item opinion policies enforce household membership and author-only editing', async () => {
  const db = new PGlite();
  try {
    // Stand-ins for Supabase-managed schemas and pgcrypto in this in-memory DB.
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key, email text);
      create function auth.uid() returns uuid language sql stable as $$
        select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid;
      $$;
      grant usage on schema auth to anon, authenticated, service_role;
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(id uuid primary key, bucket_id text, name text);
      create function storage.foldername(text) returns text[] language sql as $$ select string_to_array($1,'/') $$;
      create function public.gen_random_bytes(n integer) returns bytea language sql volatile as $$
        select substring(decode(repeat(replace(gen_random_uuid()::text, '-', ''), n), 'hex') from 1 for n);
      $$;
    `);
    await db.exec(read('supabase/schema.sql').replace('create extension if not exists pgcrypto;', ''));
    await db.exec(read('supabase/migrations/20260923000000_family_trips.sql'));
    await db.exec(read('supabase/migrations/20261129033538_family_trip_item_comments.sql'));
    await db.exec(read('test/sql/family-trip-item-comments.sql'));
    const { rows } = await db.query('select (select count(*) from family_trips)::int as trips, count(*)::int as comments from family_trip_item_comments');
    expect(rows).toEqual([{ trips: 0, comments: 0 }]);
  } finally {
    await db.close();
  }
}, 30000);
