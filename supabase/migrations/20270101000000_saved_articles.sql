-- Articles you add by hand on the Plan tab ("Manually upload data"): you paste one you've read,
-- and DEVELOP keeps its text and the exercises it found in it. Your coach on the Raspberry Pi reads
-- them too, and uses them before the articles it finds itself.
-- Run it BEFORE updating the Raspberry Pi. The coach's current version works with or without it.
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Tested in supabase/tests/savedArticles.test.ts.

begin;

create table public.saved_articles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  saved_on    date not null, -- your local calendar day
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  url         text check (char_length(url) <= 500 and url ~ '^https://[^[:space:]]+$'), -- only ever shown as a link
  body        text not null check (char_length(body) between 1 and 60000),
  -- [{"name": "Bench press", "sets": 3, "rep_min": 8, "rep_max": 10}]
  exercises   jsonb not null default '[]'::jsonb
              check (jsonb_typeof(exercises) = 'array' and octet_length(exercises::text) <= 8192),
  created_at  timestamptz not null default now()
);

-- Makes "your articles, newest first" fast.
create index saved_articles_user_idx on public.saved_articles (user_id, created_at desc);

-- Row Level Security: you can only ever see and change your own articles.
alter table public.saved_articles enable row level security;

create policy "Users manage their own saved articles"
  on public.saved_articles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Every visitor shares the demo account, so anything saved there would be shown to strangers:
-- the database refuses it. (That also means the demo reset has nothing to clear here.)
create or replace function public.refuse_demo_articles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from auth.users u where u.id = new.user_id and lower(u.email) = public.demo_email()) then
    raise exception 'the demo account cannot save articles';
  end if;
  return new;
end;
$$;
revoke all on function public.refuse_demo_articles() from public, anon, authenticated;

create trigger refuse_demo_articles
  before insert or update on public.saved_articles
  for each row execute function public.refuse_demo_articles();

-- The coach's login may read your articles: the newest 30, and only the configured person's.
create or replace function coach.saved_articles()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid;
begin
  select c.user_id into uid from coach.config c where c.id;
  if uid is null then
    raise exception 'coach.config has no user';
  end if;
  if exists (select 1 from auth.users u where u.id = uid and lower(u.email) = public.demo_email()) then
    raise exception 'coach.config points at the demo account';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'title', a.title, 'body', a.body, 'exercises', a.exercises)
      order by a.created_at desc), '[]'::jsonb)
    from (select * from public.saved_articles s where s.user_id = uid order by s.created_at desc limit 30) a);
end;
$$;
revoke all on function coach.saved_articles() from public, anon, authenticated;
grant execute on function coach.saved_articles() to coach_reader;

-- Advice may now cite one of your uploads. The coach never sends its link: the app adds it from your
-- own saved article. The rest of this function is as it was in 20261228000000_lifting_advice.sql.
create or replace function coach.valid_advice_item(i jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(i) = 'object'
      and not exists (select 1 from jsonb_object_keys(i) k
                      where k <> all (array['type', 'exercise_id', 'weekday', 'from', 'to', 'tip', 'basis',
                                            'log_reason', 'article_reason', 'source']))
      and coach.valid_text(i -> 'log_reason', 0, 200)
      and coach.valid_text(i -> 'article_reason', 1, 240)
      and coach.valid_whole(i -> 'weekday', 1, 7)
      and jsonb_typeof(i -> 'source') = 'object'
      and not exists (select 1 from jsonb_object_keys(i -> 'source') k where k <> all (array['title', 'source', 'url']))
      and coach.valid_text(i -> 'source' -> 'title', 1, 200)
      and coach.valid_text(i -> 'source' -> 'source', 1, 60)
      -- A publisher's article needs a link on the allowlist. One of your own uploads never has a link here.
      and case when i -> 'source' ->> 'source' = 'Your upload'
               then jsonb_typeof(i -> 'source' -> 'url') = 'null'
               else jsonb_typeof(i -> 'source' -> 'url') = 'string' and coach.allowed_link(i -> 'source' ->> 'url')
          end
      and case i ->> 'type'
        when 'improvement' then
          coach.valid_text(i -> 'tip', 1, 140) and jsonb_typeof(i -> 'to') = 'null' and jsonb_typeof(i -> 'basis') = 'null'
          and jsonb_typeof(i -> 'exercise_id') = 'null'
          and (jsonb_typeof(i -> 'from') = 'null' or coach.valid_target(i -> 'from'))
        when 'alternative' then
          coach.valid_plan_change(i) and i ->> 'basis' = 'muscles'
          and lower(i -> 'from' ->> 'name') <> lower(i -> 'to' ->> 'name')
          and (i -> 'from') - 'name' = (i -> 'to') - 'name'
        when 'adjustment' then
          coach.valid_plan_change(i) and i ->> 'basis' in ('log', 'article')
          and i -> 'from' <> i -> 'to' and i -> 'from' -> 'name' = i -> 'to' -> 'name'
        else false
      end,
    false)
$$;
revoke all on function coach.valid_advice_item(jsonb) from public, anon, authenticated;

commit;
