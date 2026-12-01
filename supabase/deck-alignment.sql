-- ABG Impact Hub: updates that line the Hub up with the "One Story, Told Many Ways" plan.
-- Run once in the Supabase SQL Editor, after supabase/materials.sql. Safe to run again: every step checks first.
--
--   1. Content Bank: each item records an owner, the date it was last verified and how often it is re-checked
--   2. Outreach results: how many people each material was sent to and how many responded (for Pilot Results)
--   3. The five audiences from the plan: "Community Stakeholders" becomes "Community Councils", and
--      "Artists & Volunteers" is added with three material types

-- 1. Content Bank ownership and review schedule
alter table public.mat_content add column if not exists owner         text;
alter table public.mat_content add column if not exists last_verified date;
alter table public.mat_content add column if not exists review_months int;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'mat_content_review_months_check') then
    alter table public.mat_content add constraint mat_content_review_months_check check (review_months is null or review_months in (1, 3, 6, 12, 24));
  end if;
end $$;

-- 2. Outreach results, one row per material. Approved materials never change, so their results live here.
create table if not exists public.mat_outreach (
  material_id  uuid primary key references public.mat_materials(id) on delete cascade,
  sent         int not null default 0 check (sent >= 0 and sent <= 1000000),
  responses    int not null default 0 check (responses >= 0 and responses <= 1000000),
  note         text check (note is null or length(note) <= 500),
  recorded_by  text not null default lower(coalesce(auth.jwt()->>'email', '')),
  recorded_at  timestamptz not null default now(),
  check (responses <= sent or sent = 0)
);
alter table public.mat_outreach enable row level security;
drop policy if exists "Staff read" on public.mat_outreach;
drop policy if exists "Staff add" on public.mat_outreach;
drop policy if exists "Staff change" on public.mat_outreach;
drop policy if exists "Admins delete" on public.mat_outreach;
create policy "Staff read" on public.mat_outreach for select to authenticated using (public.is_active_user());
create policy "Staff add" on public.mat_outreach for insert to authenticated with check (public.is_active_user());
create policy "Staff change" on public.mat_outreach for update to authenticated using (public.is_active_user()) with check (public.is_active_user());
create policy "Admins delete" on public.mat_outreach for delete to authenticated using (public.is_admin() and public.is_active_user());

-- 3. The five audiences
do $$
declare art uuid;
begin
  if not exists (select 1 from public.mat_audiences where name = 'Community Councils') then
    update public.mat_audiences set name = 'Community Councils' where name = 'Community Stakeholders' and parent_id is null;
  end if;
  if not exists (select 1 from public.mat_audiences where name = 'Artists & Volunteers') then
    update public.mat_audiences set sort = 6 where name = 'General ABG Materials' and parent_id is null and sort = 5;
    insert into public.mat_audiences (name, description, sort) values ('Artists & Volunteers', 'Teaching artists, volunteers and creative partners', 5) returning id into art;
    insert into public.mat_types (audience_id, name, channel, sort) values
      (art, 'Volunteer Recruitment Flyer', 'print', 1),
      (art, 'Artist Partnership Overview', 'print', 2),
      (art, 'Volunteer Thank-You Note', 'print', 3);
  end if;
end $$;
