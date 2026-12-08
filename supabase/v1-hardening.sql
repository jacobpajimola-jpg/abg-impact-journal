-- ABG Impact Hub v1.0 hardening. Run once in the Supabase SQL Editor after admin-roles.sql. Safe to run again.
--
-- What it changes (server-side rules for the journal's docs table):
--   1. Only administrators can delete a story (stories/...). The app already shows Delete only to administrators;
--      this makes the database enforce it too, so no one can delete a story by calling the API directly.
--   2. Recently deleted (trash/...) holds copies of deleted stories for 30 days. Only administrators can read,
--      restore or purge it. (Copies are written while an administrator deletes a story.)
-- Everything else is unchanged: active users read and write stories; settings (config/...) stay admin-only;
-- each person edits only their own profile (members/<id>).

drop policy if exists "Invited users can read"   on public.docs;
drop policy if exists "Invited users can add"    on public.docs;
drop policy if exists "Invited users can edit"   on public.docs;
drop policy if exists "Invited users can delete" on public.docs;

create policy "Invited users can read" on public.docs for select to authenticated
  using (public.is_active_user()
    and (path not like 'trash/%' or public.is_admin()));

create policy "Invited users can add" on public.docs for insert to authenticated
  with check (public.is_active_user()
    and (path not like 'config/%' or public.is_admin())
    and (path not like 'trash/%' or public.is_admin())
    and (path not like 'members/%' or path = 'members/' || auth.uid()::text));

create policy "Invited users can edit" on public.docs for update to authenticated
  using (public.is_active_user()
    and (path not like 'config/%' or public.is_admin())
    and (path not like 'trash/%' or public.is_admin())
    and (path not like 'members/%' or path = 'members/' || auth.uid()::text))
  with check (public.is_active_user()
    and (path not like 'config/%' or public.is_admin())
    and (path not like 'trash/%' or public.is_admin())
    and (path not like 'members/%' or path = 'members/' || auth.uid()::text));

create policy "Invited users can delete" on public.docs for delete to authenticated
  using (public.is_active_user()
    and (path not like 'config/%' or public.is_admin())
    and (path not like 'stories/%' or public.is_admin())
    and (path not like 'trash/%' or public.is_admin())
    and (path not like 'members/%' or path = 'members/' || auth.uid()::text));
