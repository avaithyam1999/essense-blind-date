-- Launch essentials: blind-date proposals, venues, reports and blocks,
-- pausing, and account deletion support. Run this in the Supabase SQL editor
-- AFTER birthdate.sql. Safe to re-run.
--
-- Like the user model tables, everything here is read and written only by
-- edge functions (service role). Clients never query these tables directly,
-- so nobody can see who they were paired with before the reveal.

-- ---------------------------------------------------------------------------
-- Profiles: pause, and soft "last seen" for inactivity rules.
-- ---------------------------------------------------------------------------
alter table profiles add column if not exists paused boolean not null default false;
alter table profiles add column if not exists banned boolean not null default false;
alter table profiles add column if not exists last_active_at timestamptz;
alter table profiles add column if not exists no_shows int not null default 0;
-- Expo push token for this person's phone (set by the app once they allow
-- notifications). Only edge functions send pushes.
alter table profiles add column if not exists push_token text;

-- People can update their own profile row from the app (name, answers,
-- pause, push token). They must never be able to lift their own ban or clear
-- their no-show strikes, so those two only change through edge functions.
create or replace function protect_profile_moderation() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.banned := old.banned;
    new.no_shows := old.no_shows;
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect_moderation on profiles;
create trigger profiles_protect_moderation before update on profiles
  for each row execute function protect_profile_moderation();

-- ---------------------------------------------------------------------------
-- Venues: a curated list of public places dates can happen. Add your own
-- with the Table Editor. `tags` are interests the spot suits (e.g. "coffee",
-- "live music", "art & museums"); `area` is one of lib/neighborhoods.ts.
-- ---------------------------------------------------------------------------
create table if not exists venues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  area text not null,
  address text not null,
  kind text not null default 'bar', -- coffee, bar, restaurant, activity
  tags text[] not null default '{}',
  suits text[] not null default '{}', -- availability slots it works for
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Date proposals: one row per pair. "a" and "b" are just the two seats.
-- card_for_a describes B to A (friend-style, no name), and vice versa.
-- ---------------------------------------------------------------------------
create table if not exists date_proposals (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references profiles (id) on delete cascade,
  user_b uuid not null references profiles (id) on delete cascade,
  score int not null,
  card_for_a text not null,
  card_for_b text not null,
  look_for_a text, -- a tasteful line about B's look, shown to A
  look_for_b text,
  shared text[] not null default '{}', -- shared interests, shown to both
  starts_at timestamptz not null,
  slot text not null,
  venue_id uuid references venues (id),
  status text not null default 'proposed'
    check (status in ('proposed', 'accepted', 'declined', 'expired', 'cancelled', 'completed')),
  a_response text check (a_response in ('accept', 'decline')),
  b_response text check (b_response in ('accept', 'decline')),
  a_reason text,
  b_reason text,
  a_outfit text,
  b_outfit text,
  a_checked_in_at timestamptz,
  b_checked_in_at timestamptz,
  a_feedback jsonb,
  b_feedback jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (user_a <> user_b)
);

-- After a date both people want to repeat, a chat opens for 24 hours so they
-- can swap numbers. Added separately so re-running this file upgrades older
-- copies of the table.
alter table date_proposals add column if not exists chat_closes_at timestamptz;

create table if not exists date_messages (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references date_proposals (id) on delete cascade,
  sender uuid references profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists date_messages_proposal_idx on date_messages (proposal_id, created_at);

create index if not exists date_proposals_a_idx on date_proposals (user_a, created_at desc);
create index if not exists date_proposals_b_idx on date_proposals (user_b, created_at desc);

-- ---------------------------------------------------------------------------
-- Reports and blocks. A report always blocks, and cancels any open date
-- between the two people.
-- ---------------------------------------------------------------------------
create table if not exists blocks (
  blocker uuid not null references profiles (id) on delete cascade,
  blocked uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references profiles (id) on delete set null,
  reported uuid references profiles (id) on delete set null,
  proposal_id uuid references date_proposals (id) on delete set null,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open', 'reviewing', 'actioned', 'dismissed')),
  created_at timestamptz not null default now()
);

alter table venues enable row level security;
alter table date_proposals enable row level security;
alter table blocks enable row level security;
alter table reports enable row level security;
alter table date_messages enable row level security;
-- No client policies on purpose: only edge functions (service role) read
-- and write these tables.
