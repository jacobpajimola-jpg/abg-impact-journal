-- ABG Impact Hub v1.7: AI usage tracking, the monthly AI budget and Material Builder research settings.
-- Run once in Supabase › SQL Editor. Safe to run again. Adds two tables; changes nothing that exists.
-- Requires admin-roles.sql (public.is_admin(), public.is_active_user()).
--
-- ai_usage     one row per AI request made by the Hub (written only by the ai and studio Edge Functions with the
--              server key). Records what kind of work it was, tokens, web searches and fetches, and the estimated
--              cost in US dollars. No prompt text, story text or student information is stored.
-- ai_settings  a single row of administrator settings: the monthly budget and the Material Builder research
--              defaults. Every signed-in staff member can read it; only administrators can change it.

create table if not exists public.ai_usage (
  id           bigserial primary key,
  at           timestamptz not null default now(),
  user_id      uuid,
  feature      text not null default 'other',
  model        text,
  status       text not null default 'done' check (status in ('pending', 'done', 'failed')),
  input_tokens  integer not null default 0,
  output_tokens integer not null default 0,
  cache_read_tokens integer not null default 0,
  searches     integer not null default 0,
  fetches      integer not null default 0,
  cost_usd     numeric(10, 5) not null default 0
);
create index if not exists ai_usage_at on public.ai_usage (at);

create table if not exists public.ai_settings (
  id               integer primary key default 1 check (id = 1),
  monthly_budget   numeric(10, 2) not null default 30 check (monthly_budget >= 0),
  research_default boolean not null default false,
  max_searches     integer not null default 5 check (max_searches between 0 and 20),
  max_fetches      integer not null default 5 check (max_fetches between 0 and 20),
  updated_at       timestamptz not null default now(),
  updated_by       text
);
insert into public.ai_settings (id) values (1) on conflict (id) do nothing;

alter table public.ai_usage enable row level security;
alter table public.ai_settings enable row level security;

drop policy if exists "Admins read usage" on public.ai_usage;
create policy "Admins read usage" on public.ai_usage for select to authenticated using (public.is_admin() and public.is_active_user());
-- no insert/update/delete policies: only the Edge Functions (server key) write usage

drop policy if exists "Staff read settings" on public.ai_settings;
create policy "Staff read settings" on public.ai_settings for select to authenticated using (public.is_active_user());
drop policy if exists "Admins change settings" on public.ai_settings;
create policy "Admins change settings" on public.ai_settings for update to authenticated using (public.is_admin() and public.is_active_user()) with check (public.is_admin() and public.is_active_user());

-- this month's spending, for everyone signed in (so the Material Builder can say how much budget is left)
create or replace function public.ai_month_spend() returns numeric
language sql stable security definer set search_path = public as $$
  select case when public.is_active_user() then coalesce(sum(cost_usd), 0) else 0 end from public.ai_usage where at >= date_trunc('month', now()) and status <> 'failed'
$$;
revoke all on function public.ai_month_spend() from public;
grant execute on function public.ai_month_spend() to authenticated;
