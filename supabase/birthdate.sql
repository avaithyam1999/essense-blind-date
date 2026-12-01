-- Date of birth instead of a typed age.
--
-- Run once in the Supabase SQL editor, after user-model.sql. Safe to run
-- again.
--
-- profiles.birthdate is the source of truth. profiles.age stays (the
-- existing queue and match code reads it) but is never typed by anyone:
--   * a trigger sets it from birthdate whenever a profile is saved, and
--     refuses anyone under 21;
--   * a daily job (pg_cron, 4 AM UTC) bumps it for everyone whose birthday
--     has passed.

alter table profiles add column if not exists birthdate date;

create or replace function age_from_birthdate(b date)
returns int language sql stable as $$
  select date_part('year', age(current_date, b))::int
$$;

create or replace function profiles_set_age()
returns trigger language plpgsql as $$
begin
  if new.birthdate is not null then
    if new.birthdate > current_date - interval '21 years' then
      raise exception 'Essense is 21+' using errcode = 'check_violation';
    end if;
    new.age := age_from_birthdate(new.birthdate);
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_set_age on profiles;
create trigger profiles_set_age
  before insert or update of birthdate, age on profiles
  for each row execute function profiles_set_age();

-- Refreshes every stored age. Called daily below; harmless to call by hand.
create or replace function refresh_profile_ages()
returns void language sql security definer set search_path = public as $$
  update profiles
     set age = age_from_birthdate(birthdate)
   where birthdate is not null
     and age is distinct from age_from_birthdate(birthdate);
$$;

revoke all on function refresh_profile_ages() from public, anon, authenticated;

create extension if not exists pg_cron;

select cron.unschedule('refresh-profile-ages')
  where exists (select 1 from cron.job where jobname = 'refresh-profile-ages');
select cron.schedule('refresh-profile-ages', '0 4 * * *', 'select refresh_profile_ages()');
