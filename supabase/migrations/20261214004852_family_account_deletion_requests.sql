-- Intake only. Shared Auth identities and family records must not be deleted here.
create table public.family_account_deletion_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.family_account_deletion_requests enable row level security;
revoke all on public.family_account_deletion_requests from public, anon, authenticated, service_role;
grant select on public.family_account_deletion_requests to authenticated;
grant insert (user_id) on public.family_account_deletion_requests to authenticated;

create policy "read own deletion request"
on public.family_account_deletion_requests for select to authenticated
using (user_id = (select auth.uid()) and (select auth.jwt() ->> 'is_anonymous') = 'false');

create policy "request own account deletion"
on public.family_account_deletion_requests for insert to authenticated
with check (user_id = (select auth.uid()) and (select auth.jwt() ->> 'is_anonymous') = 'false');
