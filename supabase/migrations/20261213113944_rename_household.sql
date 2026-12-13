-- Match the account, household and original name in one statement. Do not give
-- app clients UPDATE on the household table (which also holds the invitation).
create function family_private.rename_household(
  expected_household uuid, expected_user uuid, expected_name text, new_name text
) returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  requested text := btrim(new_name);
begin
  if actor is null or actor is distinct from expected_user or requested is null
    or char_length(requested) not between 1 and 40 or requested ~ '[[:cntrl:]]'
    or requested !~ '[^[:space:]]' then
    return false;
  end if;
  update public.households as h set name = requested
  where h.id = expected_household and h.owner_id = actor and h.name = expected_name
    and exists (select 1 from public.household_members as m
      where m.user_id = actor and m.household_id = h.id and m.role = 'owner');
  return found;
end;
$$;
revoke all on function family_private.rename_household(uuid,uuid,text,text) from public, anon;
grant execute on function family_private.rename_household(uuid,uuid,text,text) to authenticated;

create function public.rename_household(
  expected_household uuid, expected_user uuid, expected_name text, new_name text
) returns boolean language sql security invoker set search_path = ''
as $$ select family_private.rename_household(expected_household,expected_user,expected_name,new_name) $$;
revoke all on function public.rename_household(uuid,uuid,text,text) from public, anon;
grant execute on function public.rename_household(uuid,uuid,text,text) to authenticated;
