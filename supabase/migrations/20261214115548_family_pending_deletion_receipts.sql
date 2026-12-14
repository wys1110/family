-- A shared Auth identity may return after the family-only deletion is complete.
-- Preserve existing receipts. Only an outstanding request blocks a new one.
create unique index family_one_pending_deletion
  on public.family_account_deletion_requests(user_id) where processed_at is null;
alter table public.family_account_deletion_requests
  drop constraint family_account_deletion_requests_pkey,
  add primary key (request_id);
alter table public.family_account_deletion_requests
  drop constraint family_account_deletion_requests_request_id_key;
alter policy "read own deletion request" on public.family_account_deletion_requests
  using (user_id = (select auth.uid()) and (select auth.jwt() ->> 'is_anonymous') = 'false'
    and processed_at is null);
