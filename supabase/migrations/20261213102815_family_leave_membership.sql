-- No direct table writes for clients. Only the exact membership seen at confirmation can leave.
create schema if not exists family_private;
revoke all on schema family_private from public, anon;
grant usage on schema family_private to authenticated;

create function family_private.leave_household(expected_household uuid, expected_user uuid, expected_joined_at timestamptz)
returns boolean language plpgsql security definer
set search_path = pg_catalog, extensions, public, pg_temp
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or actor is distinct from expected_user or expected_joined_at is null then
    return false;
  end if;

  -- Join and member removal take this same household lock before changing membership.
  perform 1 from public.households h
  where h.id = expected_household and h.owner_id <> actor
    and exists (select 1 from public.household_members m
      where m.household_id = h.id and m.user_id = actor and m.role = 'member'
        and m.created_at = expected_joined_at)
  for update;
  if not found then return false; end if;

  delete from public.household_members
  where household_id = expected_household and user_id = actor and role = 'member'
    and created_at = expected_joined_at;
  if not found then return false; end if;

  -- Invalidate copies of the former invitation in the same transaction.
  update public.households set invite_code = upper(encode(gen_random_bytes(16), 'hex')),
    invite_code_expires_at = now() + interval '7 days'
  where id = expected_household;
  return true;
end;
$$;
revoke all on function family_private.leave_household(uuid,uuid,timestamptz) from public, anon;
grant execute on function family_private.leave_household(uuid,uuid,timestamptz) to authenticated;

create function public.leave_household(expected_household uuid, expected_user uuid, expected_joined_at timestamptz)
returns boolean language sql security invoker set search_path = ''
as $$ select family_private.leave_household(expected_household, expected_user, expected_joined_at) $$;
revoke all on function public.leave_household(uuid,uuid,timestamptz) from public, anon;
grant execute on function public.leave_household(uuid,uuid,timestamptz) to authenticated;
