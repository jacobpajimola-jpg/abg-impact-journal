-- ABG Impact Hub: Creative References (Impact Materials › Creative References).
-- Run once in the Supabase SQL Editor after brand.sql. Safe to run again. Nothing is deleted.
--
-- Reference documents keep living in public.brand_documents (originals and page images in the private "brand"
-- bucket). This adds what the AI learned from each one, how staff want it used, and a searchable table of short
-- reference notes (reference_chunks) so each new material retrieves only the most relevant notes instead of
-- sending whole documents to the AI.
--
-- Who can do what (same as the Brand Library): active staff read; administrators upload, edit, reprocess, archive
-- and remove. A removed reference is hidden from the library and never used, but its file is kept.

alter table public.brand_documents
  add column if not exists summary         text,
  add column if not exists kind            text,                         -- report, proposal, deck, flyer, grant, letter, guide, program, logo, photo, other
  add column if not exists categories      text[] not null default '{}', -- design, voice, knowledge, programs, stories, assets, other
  add column if not exists uses            text[] not null default '{}', -- design, voice, knowledge, facts
  add column if not exists preferred       boolean not null default false,
  add column if not exists keywords        text[] not null default '{}',
  add column if not exists audience        text,
  add column if not exists period_label    text,
  add column if not exists period_start    date,
  add column if not exists period_end      date,
  add column if not exists sensitive       boolean not null default false, -- identifiable people, minors or private details: never a source of facts
  add column if not exists processing      text not null default 'ready',
  add column if not exists processing_note text,
  add column if not exists processed_at    timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'brand_documents_processing_check') then
    alter table public.brand_documents add constraint brand_documents_processing_check check (processing in ('processing', 'ready', 'partial', 'failed'));
  end if;
  -- a reference can be removed from the library (hidden, never used) without deleting its file
  alter table public.brand_documents drop constraint if exists brand_documents_status_check;
  alter table public.brand_documents add constraint brand_documents_status_check check (status in ('active', 'archived', 'removed'));
end $$;

create table if not exists public.reference_chunks (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.brand_documents(id) on delete cascade,
  kind        text not null check (kind in ('summary', 'design', 'voice', 'phrase', 'knowledge', 'structure', 'fact', 'testimonial', 'text')),
  content     text not null check (length(content) between 1 and 4000),
  page        int,
  as_of       text,                                   -- the date or period the statement describes, when known
  meta        jsonb not null default '{}'::jsonb,
  tsv         tsvector generated always as (to_tsvector('english', content)) stored,
  created_at  timestamptz not null default now()
);
create index if not exists reference_chunks_tsv on public.reference_chunks using gin (tsv);
create index if not exists reference_chunks_doc on public.reference_chunks (document_id);

alter table public.reference_chunks enable row level security;
drop policy if exists "Staff read" on public.reference_chunks;
drop policy if exists "Admins add" on public.reference_chunks;
drop policy if exists "Admins delete" on public.reference_chunks;
create policy "Staff read" on public.reference_chunks for select to authenticated using (public.is_active_user());
create policy "Admins add" on public.reference_chunks for insert to authenticated with check (public.is_admin() and public.is_active_user());
-- notes are derived from the document, so reprocessing replaces them
create policy "Admins delete" on public.reference_chunks for delete to authenticated using (public.is_admin() and public.is_active_user());

-- Full-text search over the notes of active references. Any of the words may match; better matches rank first.
create or replace function public.search_references(q text, kinds text[] default null, doc_ids uuid[] default null, lim int default 40)
returns table (id uuid, document_id uuid, kind text, content text, page int, as_of text, meta jsonb, rank real)
language sql stable security invoker set search_path = public as $$
  with words as (
    select string_agg(distinct w, ' | ') as tq
    from regexp_split_to_table(lower(regexp_replace(coalesce(q, ''), '[^a-zA-Z0-9 ]', ' ', 'g')), '\s+') as w
    where length(w) > 2
  )
  select c.id, c.document_id, c.kind, c.content, c.page, c.as_of, c.meta, ts_rank(c.tsv, to_tsquery('english', words.tq)) as rank
  from public.reference_chunks c
  join public.brand_documents d on d.id = c.document_id and d.status = 'active'
  cross join words
  where words.tq is not null and c.tsv @@ to_tsquery('english', words.tq)
    and (kinds is null or c.kind = any(kinds))
    and (doc_ids is null or c.document_id = any(doc_ids))
  order by rank desc
  limit greatest(1, least(coalesce(lim, 40), 200));
$$;
grant execute on function public.search_references(text, text[], uuid[], int) to authenticated;

-- PowerPoint and Word files can now be stored as references, alongside PDF and images (50 MB each)
update storage.buckets
set allowed_mime_types = array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/svg+xml',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  file_size_limit = 52428800
where id = 'brand';

-- what was set up (for the person running this)
select (select count(*) from public.brand_documents where status = 'active') as active_references,
       (select count(*) from public.reference_chunks) as reference_notes;
