-- Members can replace growth photos by uploading a new object, never by overwriting the old one.
alter policy "owners can create household wallpapers" on public.household_wallpapers
with check (created_by = (select auth.uid()) and (
  (select public.is_household_owner(household_id))
  or (surface = 'growth' and (select public.is_household_member(household_id))
    and photo_path ~ ('^' || household_id::text || '/wallpapers/growth/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$'))));
alter policy "owners can update household wallpapers" on public.household_wallpapers
using ((select public.is_household_owner(household_id))
  or (surface = 'growth' and (select public.is_household_member(household_id))))
with check (created_by = (select auth.uid()) and (
  (select public.is_household_owner(household_id))
  or (surface = 'growth' and (select public.is_household_member(household_id))
    and photo_path ~ ('^' || household_id::text || '/wallpapers/growth/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$'))));

alter policy "family can upload growth photos" on storage.objects
with check (bucket_id = 'growth-photos' and public.is_household_member(((storage.foldername(name))[1])::uuid)
  and ((storage.foldername(name))[2] is distinct from 'wallpapers'
    or name ~ '^[0-9a-f-]{36}/wallpapers/growth/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$'
    or public.is_household_owner(((storage.foldername(name))[1])::uuid)));

-- A member of two homes must not move a row out of one to bypass owner-only deletion.
-- Only run the existing guard on a move; normal replacements must record the new editor.
create trigger wallpapers_preserve_household before update on public.household_wallpapers
  for each row when (new.household_id is distinct from old.household_id)
  execute function public.preserve_family_record_identity();
