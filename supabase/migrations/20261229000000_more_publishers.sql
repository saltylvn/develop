-- Two more publishers the coach may link to: Outlift and Barbell Medicine.
-- Run this once in Supabase: Dashboard > SQL Editor > paste > Run. Safe to run twice.
-- Run it BEFORE updating the Raspberry Pi: until then the database refuses advice that links to them.
-- The app checks the same list (allowedLink in lib/coach.ts). Sites the Pi no longer reads (BOXROX,
-- Stronger By Science, Men's Health, Men's Journal) stay on it, so links in older notes keep working.
-- Tested in supabase/tests/coachWorkouts.test.ts.

begin;

create or replace function coach.allowed_link(url text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    char_length(url) <= 500
      and url ~ '^https://(www\.)?(menshealth\.com|mensjournal\.com|muscleandfitness\.com|boxrox\.com|nerdfitness\.com|strongerbyscience\.com|legionathletics\.com|outlift\.com|barbellmedicine\.com)/[A-Za-z0-9._~%/?#=&+:,;@!$()*-]*$',
    false)
$$;
revoke all on function coach.allowed_link(text) from public, anon, authenticated;

commit;
