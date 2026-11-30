-- Daily sets: 10 fresh questions per person per day. Run this in the
-- Supabase SQL editor AFTER user-model.sql. Safe to re-run.
--
-- Design (approved 2026-11-30):
--   * The daily-set edge function plans each day from the traits Essense
--     knows least about, has the AI write the questions, and falls back to
--     hand-written ones for anything that fails its checks.
--   * Answers land in `answers` (from user-model.sql), one row per question.
--     Tap and slider answers update trait scores right away; open answers
--     are read by the AI when the set is finished, in the same pass that
--     rewrites the person's portrait.
--   * Only the edge function writes; people can read their own sets and
--     answers, never their scores or portrait.
--   * Voice answers use the phone's own dictation, so no audio ever reaches
--     the server.

create table if not exists daily_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  ask_date date not null,
  questions jsonb not null,
  ai_count int not null default 0, -- how many of the 10 the AI wrote
  completed_at timestamptz,
  understood_at timestamptz, -- end-of-day AI pass finished
  created_at timestamptz not null default now(),
  unique (user_id, ask_date)
);

create index if not exists daily_sets_user_date_idx on daily_sets (user_id, ask_date desc);

alter table answers add column if not exists set_id uuid references daily_sets (id) on delete cascade;
alter table answers add column if not exists question_index int;

do $$
begin
  alter table answers add constraint answers_set_question_unique unique (set_id, question_index);
exception when duplicate_object or duplicate_table then null;
end $$;

alter table daily_sets enable row level security;

drop policy if exists "daily_sets: read own" on daily_sets;
create policy "daily_sets: read own"
  on daily_sets for select
  using (auth.uid() = user_id);

-- Answers now go through the daily-set function, which turns them into
-- evidence. Clients keep read access to their own answers only.
drop policy if exists "answers: insert own" on answers;
