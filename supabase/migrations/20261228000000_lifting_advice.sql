-- Lifting plan advice from the Raspberry Pi coach (Wednesdays and Sundays), on the Plan tab.
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
--
-- Adds a fourth kind of coach note, 'advice': up to three suggested changes to your lifting plan.
--   * alternative: swap one exercise for another (the sets and reps stay).
--   * adjustment:  the same exercise with different sets or reps.
--   * improvement: a tip, which changes nothing in the plan.
-- Every suggestion must name the article it came from, on the same allowlist of sites as before.
--
-- The Pi still can't touch your plan: coach_writer can only save the note. A change happens only when
-- YOU tap Apply, in public.decide_lifting_advice(), which takes the new values from the saved note
-- (never from the browser), and only if the exercise is still exactly as it was when the coach looked.
-- Undo puts the old values back on the same terms.
-- Tested in supabase/tests/liftingAdvice.test.ts.

begin;

-- 1. The new kind, and what you decided about each suggestion: {"0": "applied", "2": "skipped"}.
alter table coach.notes add column if not exists decisions jsonb not null default '{}'::jsonb;
alter table coach.notes drop constraint if exists notes_kind_check;
alter table coach.notes add constraint notes_kind_check check (kind in ('daily', 'weekly', 'workouts', 'advice'));

-- 2. Shape rules. An exercise's target: the same limits as public.workout_exercises.
create or replace function coach.valid_whole(v jsonb, lo integer, hi integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- null (not set) or a whole number in range
  select case jsonb_typeof(v)
    when 'null' then true
    when 'number' then (v #>> '{}') ~ '^[0-9]{1,3}$' and (v #>> '{}')::integer between lo and hi
    else false
  end
$$;
revoke all on function coach.valid_whole(jsonb, integer, integer) from public, anon, authenticated;

create or replace function coach.valid_target(t jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(t) = 'object'
      and not exists (select 1 from jsonb_object_keys(t) k where k <> all (array['name', 'sets', 'rep_min', 'rep_max']))
      and coach.valid_text(t -> 'name', 1, 80)
      and btrim(t ->> 'name') = t ->> 'name'
      and coach.valid_whole(t -> 'sets', 1, 20)
      and coach.valid_whole(t -> 'rep_min', 1, 100)
      and coach.valid_whole(t -> 'rep_max', 1, 100)
      and (jsonb_typeof(t -> 'rep_min') = 'null') = (jsonb_typeof(t -> 'rep_max') = 'null')
      and (jsonb_typeof(t -> 'rep_min') = 'null'
           or lpad(t ->> 'rep_min', 3, '0') <= lpad(t ->> 'rep_max', 3, '0')),
    false)
$$;
revoke all on function coach.valid_target(jsonb) from public, anon, authenticated;

-- What a swap and an adjustment share: which exercise, from what, to what, and no tip.
create or replace function coach.valid_plan_change(i jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(i -> 'exercise_id') = 'string'
      and i ->> 'exercise_id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and coach.valid_target(i -> 'from') and coach.valid_target(i -> 'to')
      and jsonb_typeof(i -> 'tip') = 'null',
    false)
$$;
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
      and jsonb_typeof(i -> 'source' -> 'url') = 'string'
      and coach.allowed_link(i -> 'source' ->> 'url')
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

revoke all on function coach.valid_plan_change(jsonb) from public, anon, authenticated;
revoke all on function coach.valid_advice_item(jsonb) from public, anon, authenticated;

create or replace function coach.valid_note(p_kind text, p_note jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  allowed text[];
begin
  if p_note is null or jsonb_typeof(p_note) <> 'object' then
    return false;
  end if;
  allowed := case p_kind
    when 'daily'    then array['headline', 'yesterday', 'week_so_far', 'focuses', 'safety']
    when 'weekly'   then array['headline', 'wins', 'trends', 'focuses', 'safety']
    when 'workouts' then array['headline', 'plan_summary', 'picks']
    when 'advice'   then array['headline', 'plan_summary', 'items']
  end;
  if allowed is null or exists (select 1 from jsonb_object_keys(p_note) k where k <> all (allowed)) then
    return false;
  end if;
  if p_note ? 'safety' and not coach.valid_text_list(p_note -> 'safety', 1, 3, 200) then
    return false;
  end if;
  if p_kind = 'workouts' then
    return octet_length(p_note::text) <= 8192
       and coach.valid_text(p_note -> 'headline', 1, 80)
       and coach.valid_text(p_note -> 'plan_summary', 1, 600)
       and jsonb_typeof(p_note -> 'picks') = 'array'
       and jsonb_array_length(p_note -> 'picks') between 1 and 5
       and not exists (select 1 from jsonb_array_elements(p_note -> 'picks') p where coach.valid_pick(p) is not true);
  end if;
  if p_kind = 'advice' then
    -- No items is fine: some weeks nothing needs changing.
    return octet_length(p_note::text) <= 8192
       and coach.valid_text(p_note -> 'headline', 1, 80)
       and coach.valid_text(p_note -> 'plan_summary', 1, 400)
       and jsonb_typeof(p_note -> 'items') = 'array'
       and jsonb_array_length(p_note -> 'items') <= 3
       and not exists (select 1 from jsonb_array_elements(p_note -> 'items') i where coach.valid_advice_item(i) is not true);
  end if;
  if p_kind = 'daily' then
    return octet_length(p_note::text) <= 2048
       and coach.valid_text(p_note -> 'headline', 1, 80)
       and coach.valid_text(p_note -> 'yesterday', 1, 300)
       and coach.valid_text(p_note -> 'week_so_far', 0, 260)
       and coach.valid_text_list(p_note -> 'focuses', 1, 2, 160);
  end if;
  return octet_length(p_note::text) <= 8192
     and coach.valid_text(p_note -> 'headline', 1, 80)
     and coach.valid_text_list(p_note -> 'wins', 1, 3, 160)
     and coach.valid_text_list(p_note -> 'trends', 1, 3, 160)
     and coach.valid_text_list(p_note -> 'focuses', 2, 3, 160);
end;
$$;
revoke all on function coach.valid_note(text, jsonb) from public, anon, authenticated;

-- 3. Saving: like workout picks, for today only.
create or replace function coach.save_note(
  p_kind text,
  p_for_date date,
  p_note jsonb,
  p_model text,
  p_prompt_version text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid   uuid;
  tz    text;
  today date;
begin
  select c.user_id into uid from coach.config c where c.id;
  if uid is null then
    raise exception 'coach.config has no user';
  end if;
  if exists (select 1 from auth.users u where u.id = uid and lower(u.email) = public.demo_email()) then
    raise exception 'coach.config points at the demo account';
  end if;

  select coalesce(p.timezone, 'UTC') into tz from public.profiles p where p.id = uid;
  today := (now() at time zone coalesce(tz, 'UTC'))::date;

  -- Only today's note or picks (a day of slack for time zones), or this or last week's review.
  if p_kind in ('daily', 'workouts', 'advice') then
    if p_for_date is null or p_for_date not between today - 1 and today + 1 then
      raise exception '% notes are only for today', p_kind;
    end if;
  elsif p_kind = 'weekly' then
    if p_for_date is null or extract(isodow from p_for_date) <> 1
       or p_for_date not between (today - (extract(isodow from today)::integer - 1)) - 7
                             and (today - (extract(isodow from today)::integer - 1)) then
      raise exception 'weekly reviews are only for this or last week (a Monday)';
    end if;
  else
    raise exception 'kind must be daily, weekly, workouts or advice';
  end if;

  if coach.valid_note(p_kind, p_note) is not true then  -- null (unknown) counts as invalid
    raise exception 'note has the wrong shape or size';
  end if;
  if p_model is null or char_length(p_model) not between 1 and 60
     or (p_prompt_version is not null and char_length(p_prompt_version) > 40) then
    raise exception 'model or prompt version is invalid';
  end if;

  -- Advice you've already applied or skipped stays as it is: replacing it would lose your undo.
  if exists (select 1 from coach.notes n
             where n.user_id = uid and n.kind = p_kind and n.for_date = p_for_date and n.decisions <> '{}'::jsonb) then
    raise exception 'this advice has already been acted on';
  end if;

  insert into coach.notes (user_id, kind, for_date, note, model, prompt_version)
  values (uid, p_kind, p_for_date, p_note, p_model, p_prompt_version)
  on conflict (user_id, kind, for_date) do update
    set note = excluded.note,
        model = excluded.model,
        prompt_version = excluded.prompt_version,
        updated_at = now(),
        feedback = null,  -- a rewritten note hasn't been rated yet
        feedback_at = null;

  -- Keep daily notes, workout picks and advice for 90 days; weekly reviews are kept.
  delete from coach.notes n
  where n.user_id = uid and n.kind in ('daily', 'workouts', 'advice') and n.for_date < today - 90;
end;
$$;
revoke all on function coach.save_note(text, date, jsonb, text, text) from public, anon, authenticated;
grant execute on function coach.save_note(text, date, jsonb, text, text) to coach_writer;

-- 4. The dot on the Plan tab: is there new advice for this day?
create or replace function public.my_coach_panel(p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid    uuid := auth.uid();
  monday date;
begin
  if uid is null or p_day is null then
    return null;
  end if;
  monday := p_day - (extract(isodow from p_day)::integer - 1);
  return jsonb_build_object(
    'daily', (select jsonb_build_object('for_date', n.for_date, 'note', n.note, 'feedback', n.feedback)
              from coach.notes n where n.user_id = uid and n.kind = 'daily' and n.for_date = p_day),
    'weekly', (select jsonb_build_object('for_date', n.for_date, 'note', n.note, 'feedback', n.feedback)
               from coach.notes n where n.user_id = uid and n.kind = 'weekly' and n.for_date = monday),
    'last_week', (select jsonb_build_object('for_date', n.for_date, 'note', n.note, 'feedback', n.feedback)
                  from coach.notes n where n.user_id = uid and n.kind = 'weekly' and n.for_date = monday - 7),
    'workouts', (select jsonb_build_object('for_date', n.for_date, 'note', n.note, 'feedback', n.feedback)
                 from coach.notes n where n.user_id = uid and n.kind = 'workouts' and n.for_date = p_day),
    'advice_ready', exists (select 1 from coach.notes n where n.user_id = uid and n.kind = 'advice' and n.for_date = p_day)
  );
end;
$$;
revoke all on function public.my_coach_panel(date) from public, anon;
grant execute on function public.my_coach_panel(date) to authenticated;

-- 5. Is one of your exercises exactly like this target (name, sets and reps)?
create or replace function coach.exercise_matches(p_user uuid, p_exercise uuid, t jsonb)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.workout_exercises e
    where e.id = p_exercise and e.user_id = p_user
      and e.name = t ->> 'name'
      and e.target_sets is not distinct from (t ->> 'sets')::smallint
      and e.rep_min is not distinct from (t ->> 'rep_min')::smallint
      and e.rep_max is not distinct from (t ->> 'rep_max')::smallint)
$$;
revoke all on function coach.exercise_matches(uuid, uuid, jsonb) from public, anon, authenticated;

-- 6. The Plan tab: your newest advice, with where each suggestion stands:
--    open, applied, skipped, or stale (you've changed that exercise since).
create or replace function public.my_lifting_advice()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'for_date', n.for_date,
    'note', n.note,
    'states', (
      select coalesce(jsonb_agg(
        coalesce(
          n.decisions ->> (x.ord - 1)::text,
          case when jsonb_typeof(x.item -> 'to') = 'object'
                    and not coach.exercise_matches(n.user_id, (x.item ->> 'exercise_id')::uuid, x.item -> 'from')
               then 'stale' else 'open' end)
        order by x.ord), '[]'::jsonb)
      from jsonb_array_elements(n.note -> 'items') with ordinality x (item, ord)))
  from coach.notes n
  where n.user_id = auth.uid() and n.kind = 'advice'
  order by n.for_date desc
  limit 1
$$;
revoke all on function public.my_lifting_advice() from public, anon;
grant execute on function public.my_lifting_advice() to authenticated;

-- 7. Apply, skip or undo one suggestion (p_item counts from 0). Returns where it stands now, or
--    'stale' when the exercise has changed since, or null when there's no such suggestion.
create or replace function public.decide_lifting_advice(p_for_date date, p_item integer, p_action text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid     uuid := auth.uid();
  advice  coach.notes%rowtype;
  item    jsonb;
  key     text := p_item::text;
  was     text;
  before  jsonb;
  after   jsonb;
begin
  if uid is null or p_item is null or p_item < 0 or p_action is null or p_action not in ('apply', 'skip', 'undo') then
    return null;
  end if;
  -- "for update": two taps at once are handled one after the other.
  select * into advice from coach.notes n
  where n.user_id = uid and n.kind = 'advice' and n.for_date = p_for_date
  for update;
  if not found then
    return null;
  end if;
  item := advice.note -> 'items' -> p_item;
  if item is null then
    return null;
  end if;
  was := advice.decisions ->> key;

  -- A repeated tap changes nothing.
  if p_action = 'apply' and was = 'applied' then return 'applied'; end if;
  if p_action = 'skip' and was = 'skipped' then return 'skipped'; end if;
  if p_action = 'undo' and was is null then return 'open'; end if;
  -- Undo first, then decide again.
  if p_action <> 'undo' and was is not null then return was; end if;

  -- Applying (or undoing) a swap or an adjustment changes your plan; a tip never does.
  if jsonb_typeof(item -> 'to') = 'object' and (p_action = 'apply' or was = 'applied') then
    before := case when p_action = 'apply' then item -> 'from' else item -> 'to' end;
    after  := case when p_action = 'apply' then item -> 'to' else item -> 'from' end;
    perform 1 from public.workout_exercises e
    where e.id = (item ->> 'exercise_id')::uuid and e.user_id = uid
    for update;
    if not coach.exercise_matches(uid, (item ->> 'exercise_id')::uuid, before) then
      return 'stale';
    end if;
    -- A swap to something that's already on that day would list it twice.
    if lower(after ->> 'name') <> lower(before ->> 'name') and exists (
      select 1 from public.workout_exercises other
      join public.workout_exercises mine on mine.day_id = other.day_id
      where mine.id = (item ->> 'exercise_id')::uuid and other.id <> mine.id
        and lower(other.name) = lower(after ->> 'name')) then
      return 'stale';
    end if;
    update public.workout_exercises e
    set name = after ->> 'name',
        target_sets = (after ->> 'sets')::smallint,
        rep_min = (after ->> 'rep_min')::smallint,
        rep_max = (after ->> 'rep_max')::smallint
    where e.id = (item ->> 'exercise_id')::uuid and e.user_id = uid;
  end if;

  update coach.notes n
  set decisions = case p_action
    when 'undo' then n.decisions - key
    else n.decisions || jsonb_build_object(key, case p_action when 'apply' then 'applied' else 'skipped' end)
  end
  where n.id = advice.id;
  return case p_action when 'apply' then 'applied' when 'skip' then 'skipped' else 'open' end;
end;
$$;
revoke all on function public.decide_lifting_advice(date, integer, text) from public, anon;
grant execute on function public.decide_lifting_advice(date, integer, text) to authenticated;

commit;
