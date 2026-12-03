-- Creative Studio: website knowledge, media permissions and document version history.
-- Run once in the Supabase SQL Editor after brand.sql and creative-references.sql. Safe to run again.
--
--   site_pages         the cached copy of each public page of www.artsbridgingthegap.org (parsed text, images,
--                      menu), with when it was read, whether it changed or disappeared, and administrator
--                      corrections and exclusions
--   site_sync          one row ('main'): when the website was last read, how often to read it, and how
--                      conflicting figures were resolved
--   site_media         photographs found on the website: none is used in a material until an administrator
--                      approves it for marketing use
--   creative_versions  saved versions of each Creative Studio document (structured data, not files)
--
-- Who can do what: active staff read everything and can refresh the website copy (the refresh runs in their
-- browser); only administrators exclude or correct pages, change the schedule, resolve conflicts and approve
-- photos. Versions are never changed or deleted.

create table if not exists public.site_pages (
  url           text primary key check (url like 'https://www.artsbridgingthegap.org/%' or url = 'https://www.artsbridgingthegap.org/'),
  path          text not null,
  title         text,
  parsed        jsonb not null default '{}'::jsonb,   -- {title, description, nav, blocks, images, text}
  content_hash  text,
  lastmod       text,                                 -- from the sitemap
  status        text not null default 'active' check (status in ('active', 'changed', 'removed')),
  http_status   int,
  error         text,
  fetched_at    timestamptz,                          -- when this copy of the content was read
  checked_at    timestamptz,                          -- when the page was last checked
  changed_at    timestamptz,
  excluded      boolean not null default false,       -- administrators: leave this page out of the knowledge base
  note          text,
  overrides     jsonb not null default '{}'::jsonb,   -- administrators: {name, kind, summary, hiddenSections}
  updated_at    timestamptz not null default now()
);
create table if not exists public.site_sync (
  id            text primary key check (id = 'main'),
  status        text not null default 'idle' check (status in ('idle', 'running', 'ok', 'error')),
  last_run_at   timestamptz,
  last_ok_at    timestamptz,
  summary       jsonb not null default '{}'::jsonb,
  error         text,
  running_by    text,
  auto          boolean not null default true,
  interval_days int not null default 7 check (interval_days between 1 and 90),
  resolutions   jsonb not null default '{}'::jsonb,   -- {topic: {value, url, by, at}}
  updated_at    timestamptz not null default now()
);
create table if not exists public.site_media (
  src           text primary key check (src like 'https://images.squarespace-cdn.com/%'),
  page_url      text,
  alt           text,
  program       text,
  status        text not null default 'review' check (status in ('review', 'approved', 'excluded')),
  note          text,
  updated_by    text default lower(coalesce(auth.jwt()->>'email', '')),
  updated_at    timestamptz not null default now()
);
create table if not exists public.creative_versions (
  id            uuid primary key default gen_random_uuid(),
  material_id   uuid not null references public.creative_materials(id) on delete cascade,
  n             int not null,
  doc           jsonb not null,
  note          text,
  kind          text not null default 'manual' check (kind in ('generated', 'manual', 'ai', 'autosave', 'restored', 'copied')),
  created_by    text not null default lower(coalesce(auth.jwt()->>'email', '')),
  created_at    timestamptz not null default now()
);
create index if not exists creative_versions_material on public.creative_versions (material_id, n desc);

alter table public.site_pages enable row level security;
alter table public.site_sync enable row level security;
alter table public.site_media enable row level security;
alter table public.creative_versions enable row level security;

drop policy if exists "Staff read" on public.site_pages;
drop policy if exists "Staff refresh" on public.site_pages;
drop policy if exists "Staff update" on public.site_pages;
create policy "Staff read" on public.site_pages for select to authenticated using (public.is_active_user());
create policy "Staff refresh" on public.site_pages for insert to authenticated with check (public.is_active_user());
create policy "Staff update" on public.site_pages for update to authenticated using (public.is_active_user()) with check (public.is_active_user());

drop policy if exists "Staff read" on public.site_sync;
drop policy if exists "Staff refresh" on public.site_sync;
drop policy if exists "Staff update" on public.site_sync;
create policy "Staff read" on public.site_sync for select to authenticated using (public.is_active_user());
create policy "Staff refresh" on public.site_sync for insert to authenticated with check (public.is_active_user());
create policy "Staff update" on public.site_sync for update to authenticated using (public.is_active_user()) with check (public.is_active_user());

drop policy if exists "Staff read" on public.site_media;
drop policy if exists "Staff add" on public.site_media;
drop policy if exists "Admins decide" on public.site_media;
create policy "Staff read" on public.site_media for select to authenticated using (public.is_active_user());
create policy "Staff add" on public.site_media for insert to authenticated with check (public.is_active_user() and (status = 'review' or public.is_admin()));
create policy "Admins decide" on public.site_media for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Staff read" on public.creative_versions;
drop policy if exists "Staff add" on public.creative_versions;
create policy "Staff read" on public.creative_versions for select to authenticated using (public.is_active_user());
create policy "Staff add" on public.creative_versions for insert to authenticated with check (
  public.is_active_user() and created_by = lower(coalesce(auth.jwt()->>'email', ''))
  and exists (select 1 from public.creative_materials m where m.id = material_id and (m.created_by = lower(coalesce(auth.jwt()->>'email', '')) or public.is_admin())));

-- staff refresh the website copy; only administrators exclude, correct, reschedule or resolve
create or replace function public.site_admin_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then new.updated_at := now(); return new; end if;
  if tg_table_name = 'site_pages' then
    if tg_op = 'INSERT' then new.excluded := false; new.note := null; new.overrides := '{}'::jsonb;
    elsif new.excluded is distinct from old.excluded or new.note is distinct from old.note or new.overrides is distinct from old.overrides then
      raise exception 'Only an administrator can exclude or correct website pages.';
    end if;
  elsif tg_table_name = 'site_sync' then
    if tg_op = 'INSERT' then new.auto := true; new.interval_days := 7; new.resolutions := '{}'::jsonb;
    elsif new.auto is distinct from old.auto or new.interval_days is distinct from old.interval_days or new.resolutions is distinct from old.resolutions then
      raise exception 'Only an administrator can change the website schedule or resolve conflicts.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists site_pages_guard on public.site_pages;
create trigger site_pages_guard before insert or update on public.site_pages for each row execute function public.site_admin_guard();
drop trigger if exists site_sync_guard on public.site_sync;
create trigger site_sync_guard before insert or update on public.site_sync for each row execute function public.site_admin_guard();

grant select, insert, update on public.site_pages, public.site_sync, public.site_media to authenticated;
grant select, insert on public.creative_versions to authenticated;
