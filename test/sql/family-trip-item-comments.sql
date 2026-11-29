-- Run against an isolated database as its owner after applying the migrations:
-- psql -v ON_ERROR_STOP=1 -f test/sql/family-trip-item-comments.sql
begin;

insert into auth.users (id, email) values
  ('ae99f873-a816-4884-8d0c-800ff58f5101', 'fixture-travel-owner@example.invalid'),
  ('ae99f873-a816-4884-8d0c-800ff58f5102', 'fixture-travel-member@example.invalid'),
  ('ae99f873-a816-4884-8d0c-800ff58f5103', 'fixture-travel-other@example.invalid');

insert into public.households (id, name, owner_id) values
  ('ae99f873-a816-4884-8d0c-800ff58f5201', 'Travel fixture family', 'ae99f873-a816-4884-8d0c-800ff58f5101'),
  ('ae99f873-a816-4884-8d0c-800ff58f5202', 'Travel fixture other family', 'ae99f873-a816-4884-8d0c-800ff58f5103');

insert into public.household_members (household_id, user_id, role) values
  ('ae99f873-a816-4884-8d0c-800ff58f5201', 'ae99f873-a816-4884-8d0c-800ff58f5101', 'owner'),
  ('ae99f873-a816-4884-8d0c-800ff58f5201', 'ae99f873-a816-4884-8d0c-800ff58f5102', 'member'),
  ('ae99f873-a816-4884-8d0c-800ff58f5202', 'ae99f873-a816-4884-8d0c-800ff58f5103', 'owner');

insert into public.family_trips (id, household_id, title, destination_label, start_date, end_date, document, created_by, updated_by)
select trip_id, household_id, 'Synthetic trip', 'Synthetic destination', date '2099-01-01', date '2099-01-02',
       '{"schemaVersion":2,"items":[{"id":"fixture-item","type":"note","dayIndex":0,"time":"10:00"}],"legacy":{}}'::jsonb,
       owner_id, owner_id
from (values
  ('ae99f873-a816-4884-8d0c-800ff58f5301'::uuid, 'ae99f873-a816-4884-8d0c-800ff58f5201'::uuid, 'ae99f873-a816-4884-8d0c-800ff58f5101'::uuid),
  ('ae99f873-a816-4884-8d0c-800ff58f5302'::uuid, 'ae99f873-a816-4884-8d0c-800ff58f5202'::uuid, 'ae99f873-a816-4884-8d0c-800ff58f5103'::uuid)
) as fixtures(trip_id, household_id, owner_id);

set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"ae99f873-a816-4884-8d0c-800ff58f5101"}';

do $$
declare
  trip_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5301';
  comment_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5401';
  comment_row public.family_trip_item_comments%rowtype;
begin
  insert into public.family_trip_item_comments (id, trip_id, item_id, body)
  values (comment_id, trip_id, 'fixture-item', 'Owner fixture comment')
  returning * into strict comment_row;

  if comment_row.created_by is distinct from auth.uid()
      or comment_row.revision <> 0 or comment_row.updated_at <> comment_row.created_at then
    raise exception 'Incorrect server-managed fields for a new comment';
  end if;

  begin
    insert into public.family_trip_item_comments (id, trip_id, item_id, body)
    values (comment_id, trip_id, 'fixture-item', 'Duplicate fixture attempt');
    raise exception 'Duplicate request ID inserted another comment';
  exception when unique_violation then null;
  end;

  begin
    insert into public.family_trip_item_comments (trip_id, item_id, body)
    values (trip_id, 'fixture-missing-item', 'Missing item');
    raise exception 'Comment accepted for a missing item';
  exception when check_violation then null;
  end;

  begin
    insert into public.family_trip_item_comments (trip_id, item_id, body)
    values (trip_id, 'fixture-item', E' \t\n ');
    raise exception 'Blank comment accepted';
  exception when check_violation then null;
  end;

  begin
    insert into public.family_trip_item_comments (trip_id, item_id, body)
    values (trip_id, 'fixture-item', repeat('x', 2001));
    raise exception 'Oversized comment accepted';
  exception when check_violation then null;
  end;
end;
$$;

set local request.jwt.claims = '{"role":"authenticated","sub":"ae99f873-a816-4884-8d0c-800ff58f5102"}';

do $$
declare
  trip_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5301';
  member_trip_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5303';
  family_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5201';
  owner_comment_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5401';
  member_comment_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5402';
  comment_row public.family_trip_item_comments%rowtype;
  managed_column text;
begin
  if not exists (
    select 1 from public.family_trips where id = trip_id
      and document -> 'items' @> '[{"id":"fixture-item","time":"10:00"}]'::jsonb
  ) then
    raise exception 'Family member cannot read the owner itinerary';
  end if;

  insert into public.family_trips (id, household_id, title, destination_label, start_date, end_date, created_by, updated_by)
  values (member_trip_id, family_id, 'Member synthetic trip', 'Synthetic destination',
    date '2099-01-01', date '2099-01-02', auth.uid(), auth.uid());

  update public.family_trips
  set title = 'Owner trip revised by member', updated_by = auth.uid()
  where id = trip_id;
  if not found then raise exception 'Family member cannot update the owner itinerary'; end if;

  if not exists (select 1 from public.family_trip_item_comments where id = owner_comment_id) then
    raise exception 'Family member cannot read the owner comment';
  end if;

  update public.family_trip_item_comments set body = 'Forbidden family edit' where id = owner_comment_id;
  if found then raise exception 'Family member edited another author comment'; end if;

  insert into public.family_trip_item_comments (id, trip_id, item_id, body)
  values (member_comment_id, trip_id, 'fixture-item', repeat('x', 2000))
  returning * into strict comment_row;
  if comment_row.created_by is distinct from auth.uid() then
    raise exception 'Family member comment has the wrong author';
  end if;

  update public.family_trip_item_comments set body = 'Updated member comment'
  where id = member_comment_id and revision = 0 returning * into strict comment_row;
  if comment_row.revision <> 1 or comment_row.updated_at < comment_row.created_at then
    raise exception 'Successful edit did not advance its revision';
  end if;

  update public.family_trip_item_comments set body = 'Stale member comment'
  where id = member_comment_id and revision = 0;
  if found then raise exception 'Stale edit overwrote the current comment'; end if;

  foreach managed_column in array array['id', 'trip_id', 'item_id', 'created_by', 'created_at', 'updated_at', 'revision']
  loop
    if has_column_privilege('public.family_trip_item_comments', managed_column, 'UPDATE') then
      raise exception 'Authenticated can update the protected column %', managed_column;
    end if;
  end loop;

  begin
    insert into public.family_trip_item_comments (trip_id, item_id, body, created_by)
    values (trip_id, 'fixture-item', 'Forged author', 'ae99f873-a816-4884-8d0c-800ff58f5101');
    raise exception 'Authenticated can supply an author ID';
  exception when insufficient_privilege then null;
  end;

  begin
    delete from public.family_trip_item_comments where id = member_comment_id;
    raise exception 'Authenticated can delete a comment';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local request.jwt.claims = '{"role":"authenticated","sub":"ae99f873-a816-4884-8d0c-800ff58f5103"}';

do $$
declare
  family_trip_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5301';
  other_trip_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5302';
  family_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5201';
  family_comment_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5401';
  other_comment_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5403';
begin
  insert into public.family_trip_item_comments (id, trip_id, item_id, body)
  values (other_comment_id, other_trip_id, 'fixture-item', 'Other family fixture comment');

  if not exists (select 1 from public.family_trips where id = other_trip_id)
    or not exists (select 1 from public.family_trip_item_comments where id = other_comment_id) then
    raise exception 'Other family cannot read its own fixture';
  end if;
  if exists (select 1 from public.family_trips where id = family_trip_id)
    or exists (select 1 from public.family_trip_item_comments where id = family_comment_id) then
    raise exception 'Cross-family itinerary or comment is visible';
  end if;

  update public.family_trips set title = 'Cross-family trip edit', updated_by = auth.uid()
  where id = family_trip_id;
  if found then raise exception 'Cross-family itinerary edit succeeded'; end if;

  begin
    insert into public.family_trips (id, household_id, title, destination_label, start_date, end_date, created_by, updated_by)
    values ('ae99f873-a816-4884-8d0c-800ff58f5304', family_id, 'Cross-family trip', 'Synthetic destination',
      date '2099-01-01', date '2099-01-02', auth.uid(), auth.uid());
    raise exception 'Cross-family itinerary creation succeeded';
  exception when insufficient_privilege then null;
  end;

  update public.family_trip_item_comments set body = 'Cross-family edit' where id = family_comment_id;
  if found then raise exception 'Cross-family edit succeeded'; end if;

  begin
    insert into public.family_trip_item_comments (trip_id, item_id, body)
    values (family_trip_id, 'fixture-item', 'Cross-family comment');
    raise exception 'Cross-family attachment succeeded';
  exception when check_violation or insufficient_privilege then null;
  end;
end;
$$;

set local request.jwt.claims = '{"role":"authenticated","sub":"ae99f873-a816-4884-8d0c-800ff58f5101"}';

do $$
declare
  family_trip_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5301';
  member_trip_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5303';
  owner_comment_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5401';
  other_comment_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5403';
begin
  if not exists (
    select 1 from public.family_trips where id = member_trip_id and title = 'Member synthetic trip'
  ) or not exists (
    select 1 from public.family_trips where id = family_trip_id and title = 'Owner trip revised by member'
  ) then
    raise exception 'Owner cannot re-read the itinerary created or changed by the family member';
  end if;

  if exists (select 1 from public.family_trip_item_comments where id = other_comment_id) then
    raise exception 'Other family comment is visible to first family';
  end if;

  update public.family_trips
  set document = jsonb_set(document, '{items,0,dayIndex}', '1'), updated_by = auth.uid()
  where id = family_trip_id;
  if not found then raise exception 'Could not move the synthetic itinerary item'; end if;

  update public.family_trip_item_comments set body = 'Comment followed moved item'
  where id = owner_comment_id and revision = 0;
  if not found then raise exception 'Comment cannot be edited after the item moved'; end if;

  update public.family_trips set archived_at = now(), updated_by = auth.uid() where id = family_trip_id;
  if not exists (select 1 from public.family_trip_item_comments where id = owner_comment_id) then
    raise exception 'Archiving hid previous comments from the family';
  end if;

  begin
    update public.family_trip_item_comments set body = 'Archived trip edit' where id = owner_comment_id;
    raise exception 'Comment accepted for an archived itinerary';
  exception when check_violation then null;
  end;

  update public.family_trips
  set document = jsonb_set(document, '{items}', '[]'), archived_at = null, updated_by = auth.uid()
  where id = family_trip_id;

  begin
    update public.family_trip_item_comments set body = 'Deleted item edit' where id = owner_comment_id;
    raise exception 'Comment edit accepted for a removed itinerary item';
  exception when check_violation then null;
  end;
end;
$$;

reset role;
delete from public.household_members
where household_id = 'ae99f873-a816-4884-8d0c-800ff58f5201'
  and user_id = 'ae99f873-a816-4884-8d0c-800ff58f5102';
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"ae99f873-a816-4884-8d0c-800ff58f5102"}';

do $$
begin
  if exists (
    select 1 from public.family_trip_item_comments
    where id in ('ae99f873-a816-4884-8d0c-800ff58f5401', 'ae99f873-a816-4884-8d0c-800ff58f5402')
  ) then
    raise exception 'Former family member can still read comments';
  end if;

  update public.family_trip_item_comments set body = 'Former member edit'
  where id = 'ae99f873-a816-4884-8d0c-800ff58f5402';
  if found then raise exception 'Former member edited their comment'; end if;
end;
$$;

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

do $$
declare
  family_trip_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5301';
  family_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5201';
  owner_id constant uuid := 'ae99f873-a816-4884-8d0c-800ff58f5101';
begin
  begin
    perform 1 from public.family_trip_item_comments where id = 'ae99f873-a816-4884-8d0c-800ff58f5401';
    raise exception 'Anonymous can query family trip comments';
  exception when insufficient_privilege then null;
  end;

  begin
    if exists (select 1 from public.family_trips where id = family_trip_id) then
      raise exception 'Anonymous can read the family itinerary';
    end if;
  exception when insufficient_privilege then null;
  end;

  begin
    update public.family_trips set title = 'Anonymous trip edit', updated_by = owner_id
    where id = family_trip_id;
    if found then raise exception 'Anonymous can update the family itinerary'; end if;
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.family_trips (id, household_id, title, destination_label, start_date, end_date, created_by, updated_by)
    values ('ae99f873-a816-4884-8d0c-800ff58f5305', family_id, 'Anonymous trip', 'Synthetic destination',
      date '2099-01-01', date '2099-01-02', owner_id, owner_id);
    raise exception 'Anonymous can create a family itinerary';
  exception when insufficient_privilege then null;
  end;

  if has_any_column_privilege('public.family_trip_item_comments', 'INSERT')
    or has_any_column_privilege('public.family_trip_item_comments', 'UPDATE') then
    raise exception 'Anonymous can write family trip comments';
  end if;
end;
$$;

rollback;
