-- App review demo: gives a reviewer account a date proposal to look at.
-- Apple and Google both require a working demo login for review. Steps:
--   1. In the app, create two accounts and finish onboarding on both, e.g.
--      review@yourdomain.com and review-partner@yourdomain.com.
--   2. Put their emails below and run this in the SQL Editor.
--   3. Give the reviewer the first login in App Store Connect / Play Console.
-- Safe to re-run: it replaces the demo proposal each time.

with r as (select id from auth.users where email = 'review@yourdomain.com'),
     p as (select id from auth.users where email = 'review-partner@yourdomain.com')
delete from date_proposals where user_a = (select id from r) or user_b = (select id from r);

insert into date_proposals (user_a, user_b, score, card_for_a, card_for_b, look_for_a, look_for_b, shared, starts_at, slot)
select
  (select id from auth.users where email = 'review@yourdomain.com'),
  (select id from auth.users where email = 'review-partner@yourdomain.com'),
  88,
  'They talk about Saturday mornings at the farmers market like it''s church, and they''ve spent a year trying to perfect a homemade pho. Warm, a little nerdy about music, and the kind of person who asks a real follow-up question.',
  'Someone who plans the trip down to the day and then happily throws the plan out for a good story. Big on live music and bad puns, and they''ll probably ask what you''re reading.',
  'Look for dark brown hair and a classic style.',
  'Look for black hair, on the taller side and a minimal style.',
  array['cooking', 'live music'],
  now() + interval '3 days',
  'weekend_nights';
