-- ABG Impact Hub: Brand Library and Creative Studio.
-- Run once in Supabase: SQL Editor > New query > paste all of this > Run. Safe to run again.
-- Requires admin-roles.sql and materials.sql (it uses public.is_admin(), public.is_active_user() and the
-- "materials" storage bucket for generated files).
--
--   brand_documents      the reference documents (original files kept in the private "brand" bucket)
--   brand_assets         logos, icons, illustrations, textures, photography, each with its source page,
--                        tags, program and usage permissions
--   brand_testimonials   published quotes found in the references; usable only once approved for reuse
--   brand_projects       project facts (murals, gardens) from the references, until they live in the journal
--   brand_guides         the brand guide (colors, type, voice, creative directions), versioned: a published
--                        version never changes, so documents made with it can always be reproduced
--   creative_materials   materials made in the Creative Studio: request, brief, sources, composition and files.
--                        Drafts until an administrator approves; approved ones never change (archive only)
--
-- Who can do what: active staff read everything here and create drafts; administrators manage the library,
-- publish guide versions and approve materials. Nobody deletes a brand file; replacing an asset keeps the old one.

create table if not exists public.brand_documents (
  id            uuid primary key default gen_random_uuid(),
  key           text unique,
  title         text not null check (length(trim(title)) between 1 and 200),
  role          text not null default 'other' check (role in ('editorial', 'story', 'promo', 'donor', 'foundation', 'other')),
  purpose       text,
  year          text,
  files         jsonb not null default '[]'::jsonb,     -- [{path, name, mime, size, sha256}] in the brand bucket
  previews      jsonb not null default '[]'::jsonb,     -- page images in the brand bucket
  pages         int,
  analysis      jsonb not null default '{}'::jsonb,     -- strengths, cautions, colors, fonts, facts found
  preferred_for text[] not null default '{}',           -- media types this reference leads (donor_summary, flyer...)
  status        text not null default 'active' check (status in ('active', 'archived')),
  replaces      uuid references public.brand_documents(id) on delete set null,
  created_by    text not null default lower(coalesce(auth.jwt()->>'email', '')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.brand_assets (
  id              uuid primary key default gen_random_uuid(),
  key             text,
  title           text not null check (length(trim(title)) between 1 and 300),
  category        text not null,                         -- logos, icons-values, icons-disciplines, photos-murals, portraits...
  path            text not null,                         -- brand bucket
  mime            text,
  width           int,
  height          int,
  transparent     boolean,
  sha256          text,
  document_id     uuid references public.brand_documents(id) on delete set null,
  page            int,
  tags            text[] not null default '{}',
  program         text,
  color           text,
  people          text,                                  -- names of identifiable people, when known
  identifiable    boolean not null default false,
  minors          boolean not null default false,
  consent         text not null default 'unknown' check (consent in ('documented', 'not_needed', 'missing', 'unknown')),
  permitted_uses  text[] not null default '{}',          -- print, presentation, online
  flag            text,                                  -- e.g. low resolution, needs original artwork
  status          text not null default 'active' check (status in ('active', 'archived', 'needs_replacement')),
  replaced_by     uuid references public.brand_assets(id) on delete set null,
  created_by      text not null default lower(coalesce(auth.jwt()->>'email', '')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index if not exists brand_assets_sha on public.brand_assets (sha256) where sha256 is not null;
create index if not exists brand_assets_cat on public.brand_assets (category);

create table if not exists public.brand_testimonials (
  id                  uuid primary key default gen_random_uuid(),
  key                 text unique,
  quote               text not null,
  speaker             text not null,
  descriptor          text,                              -- "age 20", "ABG Artist", "Teacher, Fairfax High School"
  highlights          text[] not null default '{}',      -- words shown in a brand color; each must appear in the quote
  document_id         uuid references public.brand_documents(id) on delete set null,
  page                int,
  minor               boolean not null default false,
  photo_asset_id      uuid references public.brand_assets(id) on delete set null,
  approved_for_reuse  boolean not null default false,
  notes               text,
  status              text not null default 'active' check (status in ('active', 'archived')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table if not exists public.brand_projects (
  id             uuid primary key default gen_random_uuid(),
  key            text unique,
  name           text not null,
  year           text,
  artist         text,
  size           text,
  budget         text,                                   -- partner-facing only; never shown to general audiences
  materials      text,
  location       text,
  partner        text,
  program        text,
  description    text,
  photo_asset_id uuid references public.brand_assets(id) on delete set null,
  document_id    uuid references public.brand_documents(id) on delete set null,
  page           int,
  verified       boolean not null default false,          -- an administrator confirmed the facts are current
  flag           text,
  status         text not null default 'active' check (status in ('active', 'archived')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.brand_guides (
  id            uuid primary key default gen_random_uuid(),
  version_no    int not null,
  guide         jsonb not null,
  notes         text,
  status        text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by    text not null default lower(coalesce(auth.jwt()->>'email', '')),
  created_at    timestamptz not null default now(),
  published_by  text,
  published_at  timestamptz,
  unique (version_no)
);

create table if not exists public.creative_materials (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (length(trim(title)) between 1 and 200),
  request            text,
  brief              jsonb not null default '{}'::jsonb,  -- kind, audience, purpose, format, pages, period, focus
  direction          text not null check (direction in ('editorial', 'story', 'promo', 'donor')),
  format             text not null,
  guide_id           uuid references public.brand_guides(id) on delete restrict,
  guide_version      int,
  seed               int not null default 1,
  copy               jsonb not null default '{}'::jsonb,  -- the words, with the sources behind each block
  sources            jsonb not null default '{}'::jsonb,  -- snapshot of every statistic, quote, story, project and image used
  composition        jsonb not null default '{}'::jsonb,  -- the laid-out pages, so the files can be made again exactly
  checks             jsonb not null default '[]'::jsonb,
  output             jsonb not null default '{}'::jsonb,  -- files in the materials bucket (generated/creative/...)
  history            jsonb not null default '[]'::jsonb,
  status             text not null default 'draft' check (status in ('draft', 'in_review', 'approved', 'archived')),
  regenerated_from   uuid references public.creative_materials(id) on delete set null,
  created_by         text not null default lower(coalesce(auth.jwt()->>'email', '')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  approved_by        text,
  approved_at        timestamptz
);
create index if not exists creative_materials_created on public.creative_materials (created_at desc);

-- Access rules
alter table public.brand_documents enable row level security;
alter table public.brand_assets enable row level security;
alter table public.brand_testimonials enable row level security;
alter table public.brand_projects enable row level security;
alter table public.brand_guides enable row level security;
alter table public.creative_materials enable row level security;

do $$ declare t text; begin
  foreach t in array array['brand_documents', 'brand_assets', 'brand_testimonials', 'brand_projects', 'brand_guides'] loop
    execute format('drop policy if exists "Staff read" on public.%I', t);
    execute format('drop policy if exists "Admins add" on public.%I', t);
    execute format('drop policy if exists "Admins change" on public.%I', t);
    execute format('create policy "Staff read" on public.%I for select to authenticated using (public.is_active_user())', t);
    execute format('create policy "Admins add" on public.%I for insert to authenticated with check (public.is_admin() and public.is_active_user())', t);
    execute format('create policy "Admins change" on public.%I for update to authenticated using (public.is_admin() and public.is_active_user()) with check (public.is_admin() and public.is_active_user())', t);
  end loop;
end $$;
drop policy if exists "Admins delete drafts" on public.brand_guides;
create policy "Admins delete drafts" on public.brand_guides for delete to authenticated using (public.is_admin() and public.is_active_user() and status = 'draft');

drop policy if exists "Staff read" on public.creative_materials;
drop policy if exists "Staff add" on public.creative_materials;
drop policy if exists "Staff change own" on public.creative_materials;
drop policy if exists "Delete own drafts" on public.creative_materials;
create policy "Staff read" on public.creative_materials for select to authenticated using (public.is_active_user());
create policy "Staff add" on public.creative_materials for insert to authenticated with check (public.is_active_user() and created_by = lower(coalesce(auth.jwt()->>'email', '')));
create policy "Staff change own" on public.creative_materials for update to authenticated
  using (public.is_active_user() and (created_by = lower(coalesce(auth.jwt()->>'email', '')) or public.is_admin()))
  with check (public.is_active_user());
create policy "Delete own drafts" on public.creative_materials for delete to authenticated
  using (public.is_active_user() and status = 'draft' and (created_by = lower(coalesce(auth.jwt()->>'email', '')) or public.is_admin()));

-- A published guide version never changes (only archiving); publishing records who and when.
create or replace function public.brand_guide_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text := coalesce(nullif(lower(auth.jwt()->>'email'), ''), 'system');
begin
  if tg_op = 'INSERT' then
    if new.status = 'published' then new.published_by := who; new.published_at := now(); end if;
    return new;
  end if;
  if old.status in ('published', 'archived') then
    if new.guide is distinct from old.guide or new.version_no is distinct from old.version_no or (new.status = 'published' and old.status = 'archived') or new.status = 'draft' then
      raise exception 'A published brand guide version cannot be changed. Save your changes as a new version.';
    end if;
  elsif new.status = 'published' then
    new.published_by := who; new.published_at := now();
  end if;
  return new;
end $$;
drop trigger if exists brand_guide_guard on public.brand_guides;
create trigger brand_guide_guard before insert or update on public.brand_guides for each row execute function public.brand_guide_guard();

-- Creative materials: only administrators approve; an approved material is kept exactly as it is (archive only).
create or replace function public.creative_material_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text := coalesce(nullif(lower(auth.jwt()->>'email'), ''), 'system');
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then raise exception 'Only drafts can be deleted. Archive it instead.'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    new.approved_by := null; new.approved_at := null;
    if new.status = 'approved' then new.status := 'draft'; end if;
    return new;
  end if;
  if new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'The creator and creation date of a material cannot change.';
  end if;
  if old.status = 'approved' then
    if new.status = 'archived' and new.copy = old.copy and new.composition = old.composition and new.output = old.output and new.sources = old.sources then
      if not public.is_admin() then raise exception 'Only an administrator can archive an approved material.'; end if;
      return new;
    end if;
    raise exception 'This material is approved and preserved as it is. Regenerate it to make a changed copy.';
  end if;
  if new.status = 'approved' and old.status <> 'approved' then
    if not public.is_admin() then raise exception 'Only an administrator can approve materials for external use.'; end if;
    if coalesce(jsonb_array_length(new.output->'files'), 0) = 0 then raise exception 'Generate the files before approving.'; end if;
    if exists (select 1 from jsonb_array_elements(new.checks) c where c->>'level' = 'error') then raise exception 'Resolve the errors in the checks before approving.'; end if;
    new.approved_by := who; new.approved_at := now();
  else
    new.approved_by := old.approved_by; new.approved_at := old.approved_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists creative_material_guard on public.creative_materials;
create trigger creative_material_guard before insert or update or delete on public.creative_materials for each row execute function public.creative_material_guard();

-- Private storage for reference documents and brand assets. Staff read; administrators add; nobody replaces or deletes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand', 'brand', false, 52428800, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do update set public = false, file_size_limit = 52428800, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "Staff read brand files" on storage.objects;
drop policy if exists "Admins upload brand files" on storage.objects;
create policy "Staff read brand files" on storage.objects for select to authenticated using (bucket_id = 'brand' and public.is_active_user());
create policy "Admins upload brand files" on storage.objects for insert to authenticated with check (bucket_id = 'brand' and public.is_admin() and public.is_active_user());
