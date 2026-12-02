-- ABG Impact Hub: four foundational material types (Impact Report, Partnership Packet, Slide Deck, One-Pager).
-- Run once in the Supabase SQL Editor, after materials.sql and brand.sql. Safe to run again. Nothing is deleted.
--
-- Each older, audience-specific material type records which of the four templates it now uses. Its audience,
-- purpose, templates and every material made with it stay exactly as they are; the audience becomes search
-- metadata in the Materials Library. Types that don't clearly fit (thank-you notes) are left without a category and
-- appear under Manage Templates › Needs review for an administrator to decide. A choice an administrator makes is
-- never overwritten by running this again.

alter table public.mat_types add column if not exists category text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'mat_types_category_check') then
    alter table public.mat_types add constraint mat_types_category_check
      check (category is null or category in ('impact_report', 'partnership_packet', 'slide_deck', 'one_pager'));
  end if;
end $$;
comment on column public.mat_types.category is 'Which of the four foundational templates this older material type uses; null = needs review';

update public.mat_types set category = case
    when name ~* 'thank[- ]you' then null
    when name ~* 'presentation|deck|slides' then 'slide_deck'
    when name ~* 'proposal|packet|partnership overview|sponsorship' then 'partnership_packet'
    when name ~* 'one[- ]pager|overview|flyer|appeal|student impact summary' then 'one_pager'
    when name ~* 'report|impact summary|giving summary|renewal summary' then 'impact_report'
    else null end
  where category is null;

-- what the mapping produced (for the person running this)
select category, count(*) as material_types, string_agg(name, ', ' order by name) as names
  from public.mat_types group by category order by category nulls last;
