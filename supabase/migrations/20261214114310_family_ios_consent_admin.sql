-- Only the operator mailbox holds the consent text and reply.
-- No triggers or changes on shared Auth, membership or growth records.
create schema if not exists family_private;
revoke all on schema family_private from public, anon;
grant usage on schema family_private to authenticated;

create table family_private.ios_consents (
  household_id uuid not null,
  user_id uuid not null,
  request_id uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  identity_stamp bytea not null,
  status text not null default 'pending' check (status in ('pending','sent','approved')),
  primary key (household_id,user_id),
  foreign key (household_id,user_id) references public.household_members(household_id,user_id) on delete cascade
);
alter table family_private.ios_consents enable row level security;
revoke all on family_private.ios_consents from public, anon, authenticated, service_role;

-- Preserve existing deletion receipts, including their original dates and column grants.
alter table public.family_account_deletion_requests
  add column request_id uuid not null unique default gen_random_uuid(),
  add column processed_at timestamptz;

-- Internal use only. Use live Auth and membership, never client-provided identity fields.
create view family_private.ios_verified_members as
  select m.household_id, m.user_id, u.email,
    sha256(convert_to(jsonb_build_array(u.email, extract(epoch from u.email_confirmed_at),
      extract(epoch from m.created_at), m.role)::text, 'UTF8')) as identity_stamp
  from public.household_members m join auth.users u on u.id = m.user_id
  where u.email_confirmed_at is not null and nullif(u.email, '') is not null
    and not u.is_anonymous and u.deleted_at is null;
revoke all on family_private.ios_verified_members from public, anon, authenticated, service_role;

create function family_private.ios_actor(require_admin boolean)
returns uuid language plpgsql stable security invoker set search_path = ''
as $$
declare actor uuid := auth.uid();
begin
  if actor is null or (auth.jwt()->>'is_anonymous') is distinct from 'false'
    or not exists (select from auth.users u where u.id = actor and not u.is_anonymous
      and u.deleted_at is null and u.email_confirmed_at is not null
      and nullif(u.email,'') = auth.jwt()->>'email')
    or (require_admin and public.is_platform_admin() is not true)
  then raise exception 'permission denied' using errcode = '42501'; end if;
  return actor;
end;
$$;
revoke all on function family_private.ios_actor(boolean) from public, anon, authenticated, service_role;

create function family_private.ios_consent(action text, home uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare actor uuid := family_private.ios_actor(false); stamp bytea; result text;
begin
  select v.identity_stamp into stamp from family_private.ios_verified_members v
    where v.household_id = home and v.user_id = actor;
  if stamp is null then raise exception 'membership required' using errcode = '42501'; end if;

  if action = 'revoke' then
    delete from family_private.ios_consents where household_id = home and user_id = actor;
    return 'none';
  elsif action = 'request' then
    insert into family_private.ios_consents as c (household_id,user_id,identity_stamp)
      values (home,actor,stamp)
      on conflict (household_id,user_id) do update
        set request_id = excluded.request_id, created_at = excluded.created_at,
            identity_stamp = excluded.identity_stamp, status = 'pending'
        where c.identity_stamp <> excluded.identity_stamp;
  elsif action is distinct from 'status' then
    raise exception 'invalid action' using errcode = '22023';
  end if;

  select case when status = 'approved' then 'approved' else 'pending' end into result
    from family_private.ios_consents where household_id = home and user_id = actor and identity_stamp = stamp;
  return coalesce(result,'none');
end;
$$;

create function family_private.ios_admin_queue()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  perform family_private.ios_actor(true);
  return (select coalesce(jsonb_agg(q order by q.created_at, q.request_id), '[]'::jsonb)
    from (
      select 'consent' as kind, c.request_id, v.email, c.created_at, c.status
        from family_private.ios_consents c
        join family_private.ios_verified_members v using (household_id,user_id,identity_stamp)
      union all
      select 'deletion', d.request_id, u.email, d.created_at,
        case when d.processed_at is null then 'pending' else 'processed' end
        from public.family_account_deletion_requests d join auth.users u on d.user_id = u.id
    ) q);
end;
$$;

create function family_private.ios_admin_review(kind text, target uuid, next_status text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform family_private.ios_actor(true);
  if kind = 'consent' and next_status in ('sent','approved') then
    update family_private.ios_consents c set status = next_status
      from family_private.ios_verified_members v
      where c.request_id = target and v.household_id = c.household_id and v.user_id = c.user_id
        and v.identity_stamp = c.identity_stamp
        and c.status = case next_status when 'sent' then 'pending' else 'sent' end;
  elsif kind = 'deletion' and next_status = 'processed' then
    -- Manual completion marker only, after the operator has actually handled deletion.
    update public.family_account_deletion_requests
      set processed_at = now() where request_id = target and processed_at is null;
  else
    raise exception 'invalid review' using errcode = '22023';
  end if;
  if not found then raise exception 'request unavailable or stale' using errcode = 'P0002'; end if;
end;
$$;

revoke all on function family_private.ios_consent(text,uuid), family_private.ios_admin_queue(),
  family_private.ios_admin_review(text,uuid,text) from public, anon, authenticated, service_role;
grant execute on function family_private.ios_consent(text,uuid), family_private.ios_admin_queue(),
  family_private.ios_admin_review(text,uuid,text) to authenticated;

create function public.family_ios_consent_status(p_household_id uuid)
returns text language sql security invoker set search_path = ''
as $$ select family_private.ios_consent('status',p_household_id) $$;
create function public.family_ios_consent_request(p_household_id uuid)
returns text language sql security invoker set search_path = ''
as $$ select family_private.ios_consent('request',p_household_id) $$;
create function public.family_ios_consent_revoke(p_household_id uuid)
returns text language sql security invoker set search_path = ''
as $$ select family_private.ios_consent('revoke',p_household_id) $$;
create function public.family_ios_admin_queue()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select family_private.ios_admin_queue() $$;
create function public.family_ios_admin_review(p_kind text,p_request_id uuid,p_status text)
returns void language sql security invoker set search_path = ''
as $$ select family_private.ios_admin_review(p_kind,p_request_id,p_status) $$;

revoke all on function public.family_ios_consent_status(uuid), public.family_ios_consent_request(uuid),
  public.family_ios_consent_revoke(uuid), public.family_ios_admin_queue(),
  public.family_ios_admin_review(text,uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.family_ios_consent_status(uuid), public.family_ios_consent_request(uuid),
  public.family_ios_consent_revoke(uuid), public.family_ios_admin_queue(),
  public.family_ios_admin_review(text,uuid,text) to authenticated;
