create table public.family_trip_item_comments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.family_trips(id) on delete cascade,
  item_id text not null check (item_id <> ''),
  body text not null check (char_length(body) <= 2000 and body ~ '[^[:space:]]'),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 0 check (revision >= 0)
);

create index family_trip_item_comments_trip_created_idx
  on public.family_trip_item_comments (trip_id, created_at, id);
create index family_trip_item_comments_created_by_idx
  on public.family_trip_item_comments (created_by);

alter table public.family_trip_item_comments enable row level security;
revoke all on public.family_trip_item_comments from public, anon, authenticated, service_role;
grant select on public.family_trip_item_comments to authenticated;
grant insert (id, trip_id, item_id, body) on public.family_trip_item_comments to authenticated;
grant update (body) on public.family_trip_item_comments to authenticated;

create policy "members can view family trip item comments"
  on public.family_trip_item_comments for select to authenticated
  using (exists (
    select 1 from public.family_trips as trip
    where trip.id = trip_id and public.is_household_member(trip.household_id)
  ));

create policy "members can create family trip item comments"
  on public.family_trip_item_comments for insert to authenticated
  with check (created_by = (select auth.uid()) and exists (
    select 1 from public.family_trips as trip
    where trip.id = trip_id and public.is_household_member(trip.household_id)
  ));

create policy "authors can edit family trip item comments"
  on public.family_trip_item_comments for update to authenticated
  using (created_by = (select auth.uid()) and exists (
    select 1 from public.family_trips as trip
    where trip.id = trip_id and public.is_household_member(trip.household_id)
  ))
  with check (created_by = (select auth.uid()) and exists (
    select 1 from public.family_trips as trip
    where trip.id = trip_id and public.is_household_member(trip.household_id)
  ));

create function public.validate_family_trip_item_comment()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Moving a scheduled item retains its ID. Lock the active parent while checking
  -- the item so a concurrent trip edit cannot invalidate this write mid-transaction.
  perform 1 from public.family_trips as trip
  where trip.id = new.trip_id
    and trip.archived_at is null
    and public.is_household_member(trip.household_id)
    and (trip.document -> 'items') @> jsonb_build_array(jsonb_build_object('id', new.item_id))
  for share;

  if not found then
    raise exception using errcode = '23514', message = 'The trip item is unavailable.';
  end if;

  if tg_op = 'UPDATE' then
    new.revision := old.revision + 1;
    new.updated_at := clock_timestamp();
  end if;
  return new;
end;
$$;

create trigger family_trip_item_comments_validate
  before insert or update on public.family_trip_item_comments
  for each row execute function public.validate_family_trip_item_comment();

revoke execute on function public.validate_family_trip_item_comment()
  from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
