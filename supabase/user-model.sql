-- User model: trait scores with confidence, interests, an AI-written
-- portrait, and the evidence behind every score. Run this in the Supabase
-- SQL editor AFTER schema.sql and daily-questions.sql. Safe to re-run.
--
-- Design (approved 2026-11-30):
--   * Each person is described by ~30 traits (0-100 score + 0-1 confidence),
--     a list of specific interests, and a short written portrait.
--   * Every answer becomes evidence (trait, value, strength, quote). Scores
--     are always recomputable from trait_evidence, so the scoring rules in
--     supabase/functions/_shared/userModel.ts can change without data loss.
--   * Nobody can read their own trait scores, evidence or portrait. Those
--     tables have RLS on and no client policies; only the service role
--     (edge functions) reads and writes them.
--   * Relationship type is a three-way choice: casual, in between, serious.
--   * Members are 21+ and set a preferred age range.

-- ---------------------------------------------------------------------------
-- Profile additions: preferred age range, 21+ minimum.
-- Physical features (hair_color, eye_color, height_band, build) live in the
-- existing physical_description jsonb alongside the free-text card details.
-- ---------------------------------------------------------------------------
alter table profiles add column if not exists age_min_pref int;
alter table profiles add column if not exists age_max_pref int;

do $$
begin
  alter table profiles add constraint profiles_age_pref_range
    check (
      (age_min_pref is null or age_min_pref >= 21)
      and (age_max_pref is null or age_max_pref <= 99)
      and (age_min_pref is null or age_max_pref is null or age_min_pref <= age_max_pref)
    );
exception when duplicate_object then null;
end $$;

-- NOT VALID: applies to new and updated rows without failing on any
-- existing test accounts under 21.
do $$
begin
  alter table profiles add constraint profiles_age_21_plus check (age >= 21) not valid;
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- Relationship type: move stored answers onto the three-way choice.
-- ---------------------------------------------------------------------------
update profiles
set questionnaire = jsonb_set(
  questionnaire,
  '{values_lifestyle,relationship_intent}',
  to_jsonb(case questionnaire #>> '{values_lifestyle,relationship_intent}'
    when 'long-term relationship' then 'serious'
    else 'in between'
  end)
)
where questionnaire #>> '{values_lifestyle,relationship_intent}' in (
  'long-term relationship',
  'long-term, open to short-term',
  'short-term, open to long-term',
  'not sure yet, figuring it out'
);

-- ---------------------------------------------------------------------------
-- traits: the catalog. Mirrors supabase/functions/_shared/traits.ts
-- (tests/userModel.test.ts checks the two stay in sync).
-- ---------------------------------------------------------------------------
create table if not exists traits (
  key text primary key,
  trait_group text not null check (trait_group in ('values', 'life_shape', 'character', 'relationship', 'goals')),
  label text not null,
  low_label text not null,
  high_label text not null,
  description text not null,
  weight int not null check (weight between 1 and 3),
  compare text not null check (compare in ('similar', 'tolerant', 'complement')),
  is_core boolean not null default false
);

insert into traits (key, trait_group, label, low_label, high_label, description, weight, compare, is_core) values
  ('family_closeness', 'values', 'Family closeness', 'Independent from family', 'Family is woven into every week', 'How close and in touch the person is with their family. Distance is not a flaw.', 2, 'similar', false),
  ('faith_importance', 'values', 'Faith', 'Not part of life', 'Central to life', 'How important religion or spirituality is in their life and in a partner.', 3, 'similar', true),
  ('politics_importance', 'values', 'Politics', 'Rarely matters', 'Very important', 'How much political views matter to them day to day and in a partner.', 2, 'similar', false),
  ('ambition', 'values', 'Ambition', 'A job is a job', 'Career is a big part of me', 'How central work and career growth are to their identity and time.', 2, 'similar', false),
  ('money_saver', 'values', 'Money style', 'Money is for living now', 'Careful saver', 'Everyday relationship with money, from enjoying it now to saving for later. Never judgmental.', 2, 'tolerant', false),
  ('generosity', 'values', 'Generosity', 'Keeps things even', 'Gives freely', 'How readily they give time, money and effort to the people around them.', 1, 'similar', false),
  ('honesty_directness', 'values', 'Honesty style', 'Tactful, softens things', 'Says it straight', 'Whether they lean toward blunt honesty or careful tact when the truth is uncomfortable.', 2, 'tolerant', false),
  ('spontaneity', 'life_shape', 'Plans vs spontaneity', 'Loves a plan and a routine', 'Throws out the plan', 'Preference for routine and planning versus going with the flow.', 2, 'complement', false),
  ('night_owl', 'life_shape', 'Daily rhythm', 'Early bird', 'Night owl', 'When in the day they come alive.', 1, 'tolerant', false),
  ('social_battery', 'life_shape', 'Social battery', 'Recharges alone', 'Energized by people', 'How much social time energizes versus drains them.', 3, 'tolerant', true),
  ('outdoorsy', 'life_shape', 'Outdoors', 'Happiest indoors', 'Happiest outside', 'How much of their happy place is outdoors versus indoors.', 1, 'tolerant', false),
  ('tidiness', 'life_shape', 'Tidiness', 'Comfortably lived-in', 'Everything in its place', 'How tidy and organized they keep their space day to day.', 1, 'tolerant', false),
  ('drinking', 'life_shape', 'Drinking', 'Doesn''t drink', 'Drinks regularly', 'How much alcohol is part of their social life.', 2, 'tolerant', false),
  ('travel_appetite', 'life_shape', 'Travel', 'Rarely travels', 'Always on the move', 'How much they travel or want to.', 1, 'tolerant', false),
  ('fitness', 'life_shape', 'Active lifestyle', 'Not really into it', 'Training is part of who I am', 'How much exercise and physical activity shape their week.', 2, 'tolerant', false),
  ('food_adventure', 'life_shape', 'Food', 'Loyal to favorites', 'Will try anything', 'Openness to new food, places and experiences around eating.', 1, 'tolerant', false),
  ('punctuality', 'life_shape', 'Punctuality', 'Runs on their own time', 'Always early', 'How they relate to time and being on time.', 1, 'tolerant', false),
  ('warmth', 'character', 'Warmth', 'Reserved at first', 'Warm from the first minute', 'How quickly and openly warm they are with people.', 2, 'similar', false),
  ('emotional_openness', 'character', 'Emotional openness', 'Keeps feelings close', 'Wears their heart on their sleeve', 'How readily they share what they feel.', 2, 'similar', false),
  ('conflict_directness', 'character', 'Conflict style', 'Needs space before talking', 'Addresses it right away', 'How they handle disagreement: right away, together, after time to think, or by avoiding it.', 3, 'similar', true),
  ('curiosity', 'character', 'Curiosity', 'Content with what they know', 'Always learning something', 'Appetite for new ideas, skills and questions.', 2, 'similar', false),
  ('playfulness', 'character', 'Playfulness', 'Dry and understated', 'Silly and playful', 'How playful and goofy their humor and energy are.', 2, 'similar', false),
  ('steadiness', 'character', 'Steadiness', 'Feels things intensely', 'Calm under pressure', 'How steady they stay when life gets stressful.', 2, 'complement', false),
  ('risk_appetite', 'character', 'Risk appetite', 'Plays it safe', 'Rolls the dice', 'Comfort with uncertainty and new risks in everyday choices.', 1, 'tolerant', false),
  ('need_for_space', 'relationship', 'Space vs togetherness', 'Wants lots of time together', 'Needs plenty of own time', 'How much independent time they need inside a relationship.', 3, 'similar', false),
  ('pace', 'relationship', 'Pace', 'Takes it slow', 'Moves fast when it feels right', 'How quickly they like things to progress once there is a spark.', 3, 'similar', true),
  ('contact_frequency', 'relationship', 'Keeping in touch', 'Checks in now and then', 'Talks all day', 'How often they like to text or talk with someone they are seeing.', 2, 'similar', false),
  ('physical_affection', 'relationship', 'Affection', 'Shows care in other ways', 'Very physically affectionate', 'How much physical closeness is part of how they show and feel care.', 2, 'similar', false),
  ('relationship_seriousness', 'goals', 'What they''re looking for', 'Something casual', 'Something serious', 'Whether they want something casual, serious, or in between right now.', 3, 'similar', true),
  ('rootedness', 'goals', 'Staying put', 'Could move anywhere', 'Rooted in Atlanta', 'How settled they are in the city and how likely to stay.', 1, 'tolerant', false)
on conflict (key) do update set
  trait_group = excluded.trait_group,
  label = excluded.label,
  low_label = excluded.low_label,
  high_label = excluded.high_label,
  description = excluded.description,
  weight = excluded.weight,
  compare = excluded.compare,
  is_core = excluded.is_core;

-- ---------------------------------------------------------------------------
-- answers: every answer to a daily question, typed or transcribed from voice.
-- Voice audio is never stored; only the confirmed transcript lands here.
-- ---------------------------------------------------------------------------
create table if not exists answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  asked_on date not null default current_date,
  question text not null,
  answer_format text not null check (answer_format in ('open', 'voice', 'tap', 'slider')),
  answer_text text,
  answer_value jsonb,
  target_traits text[] not null default '{}',
  skipped boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists answers_user_date_idx on answers (user_id, asked_on);

-- ---------------------------------------------------------------------------
-- trait_evidence: one row per (answer, trait) signal. source_ref is the
-- onboarding question key, or the answers.id / proposal id it came from.
-- ---------------------------------------------------------------------------
create table if not exists trait_evidence (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  trait_key text not null references traits (key),
  value numeric not null check (value between 0 and 100),
  strength int not null check (strength between 1 and 3),
  source text not null check (source in ('onboarding', 'daily', 'decline', 'date')),
  source_ref text not null,
  quote text,
  created_at timestamptz not null default now()
);

create index if not exists trait_evidence_user_idx on trait_evidence (user_id, trait_key);

-- ---------------------------------------------------------------------------
-- user_traits: current score + confidence per trait, rebuilt from evidence.
-- weight_sum / value_sum / value_sq_sum let one new answer update a trait
-- without re-reading all its evidence.
-- ---------------------------------------------------------------------------
create table if not exists user_traits (
  user_id uuid not null references profiles (id) on delete cascade,
  trait_key text not null references traits (key),
  score int not null check (score between 0 and 100),
  confidence numeric not null check (confidence between 0 and 1),
  weight_sum numeric not null default 0,
  value_sum numeric not null default 0,
  value_sq_sum numeric not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, trait_key)
);

-- ---------------------------------------------------------------------------
-- user_interests: specific things a person is into ("Sunday Beltline runs"),
-- each with a broad category for scoring and how much it matters to them.
-- ---------------------------------------------------------------------------
create table if not exists user_interests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  label text not null,
  category text not null,
  importance int not null default 2 check (importance between 1 and 3),
  source text not null check (source in ('onboarding', 'daily', 'decline', 'date')),
  created_at timestamptz not null default now(),
  unique (user_id, label)
);

-- ---------------------------------------------------------------------------
-- user_portrait: the AI-written description of the person, rewritten after
-- each day's answers, plus the open questions the daily planner chases.
-- Hidden from the person it describes.
-- ---------------------------------------------------------------------------
create table if not exists user_portrait (
  user_id uuid primary key references profiles (id) on delete cascade,
  summary text not null default '',
  open_questions text[] not null default '{}',
  recognizable boolean not null default false,
  version int not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table traits enable row level security;
alter table answers enable row level security;
alter table trait_evidence enable row level security;
alter table user_traits enable row level security;
alter table user_interests enable row level security;
alter table user_portrait enable row level security;

-- The catalog is not secret.
drop policy if exists "traits: readable by signed-in users" on traits;
create policy "traits: readable by signed-in users"
  on traits for select
  to authenticated
  using (true);

-- People can see and add their own answers (their own words).
drop policy if exists "answers: read own" on answers;
create policy "answers: read own"
  on answers for select
  using (auth.uid() = user_id);

drop policy if exists "answers: insert own" on answers;
create policy "answers: insert own"
  on answers for insert
  with check (auth.uid() = user_id);

-- trait_evidence, user_traits, user_interests and user_portrait have no
-- client policies on purpose: with RLS on, only the service role can touch
-- them, so nobody can read or change how the app sees them.
