# Blind Date — MVP app

A cross-platform (iOS + Android) prototype of the Blind Date concept: no photos anywhere, users swipe on written descriptions, and name + physical description unlock only after a mutual match. Built with Expo/React Native + Supabase.

This is a working MVP scaffold meant for testing on your own device, not an app-store-ready build. See the "What's not done yet" section before showing this to real users.

## Stack

- **App**: Expo (React Native + TypeScript), Expo Router for navigation
- **Backend**: Supabase (Postgres + Auth). All matching/curation logic lives in `supabase/schema.sql` as Postgres functions, not in the app.

## 1. Create your Supabase project

1. Go to [supabase.com](https://supabase.com), create a new project.
2. In the SQL Editor, paste the entire contents of `supabase/schema.sql` and run it. This creates all tables, the compatibility scoring function, the curated-queue function, and row-level security policies.
3. In Project Settings → API, copy your Project URL and `anon` public key.

## 2. Configure the app

```
cp .env.example .env
```

Fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` from step 1.

## 3. Install and run

```
npm install
npm run start
```

Scan the QR code with the Expo Go app on your phone (iOS or Android), or press `i`/`a` in the terminal to open an iOS Simulator / Android Emulator if you have Xcode/Android Studio installed.

## Deploy the web build to Vercel

The app also runs in the browser (via `react-native-web`), and that build is what's hosted on Vercel. `vercel.json` already sets everything Vercel needs: it runs `npm run build:web` (`expo export --platform web`), serves the `dist/` folder, and rewrites every path to `index.html` so client-side routes like `/welcome` work on refresh.

**One-time setup (connect GitHub so every push deploys):**

1. In Vercel, open the existing project (or **Add New → Project**) and under **Settings → Git**, connect the `essense-blind-date` GitHub repo. Production branch: `main`.
2. Leave **Framework Preset** as "Other". Build/output settings come from `vercel.json`, so you don't need to override anything.
3. Under **Settings → Environment Variables**, add these for **Production** and **Preview**:

   | Name | Value |
   | --- | --- |
   | `EXPO_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
   | `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → `anon` public key |

   These are baked into the JS bundle at build time, so after changing one you must **redeploy**. Never add the service role key or `ANTHROPIC_API_KEY` to Vercel; the app doesn't need them and anything here ships to browsers.
4. In Supabase → **Authentication → URL Configuration**, set **Site URL** to your Vercel production URL and add `https://*.vercel.app` (or your preview domain) to **Redirect URLs**, so email-confirmation links land on the deployed site instead of `localhost`.

After that, pushes to `main` deploy to production and every pull request gets a preview URL.

**Build locally the same way Vercel does:**

```
npm ci
npm run build:web        # reads .env, outputs dist/
npx serve dist --single  # optional: preview at http://localhost:3000
```

## 4. Try it

1. Sign up with a real or throwaway email (Supabase's default email confirmation may require a real inbox — you can disable "Confirm email" in Authentication → Providers → Email for local testing).
2. Complete onboarding: basic info → questionnaire → self-description → physical description.
3. You'll land on the swipe deck. With only your own account signed up, the queue will be empty — see the seeding step below to populate other profiles to swipe on.

### Populate sample profiles (recommended for testing)

`supabase/sample-profiles.json` has the 20 diverse sample profiles from the prototyping phase. `scripts/seed.js` turns them into real accounts in your Supabase project so you have something to actually swipe on and test the queue/exposure-cap logic against:

```
SUPABASE_URL=https://your-project.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key \
node scripts/seed.js
```

Get the service role key from Project Settings → API (**never** put this in the app itself — it bypasses row-level security). All seeded accounts share the password `seed-password-123!`. Sign in as one of them (e.g. `p01@seed.blinddate.local`) to see the rest of the seeded pool in your queue.

### Daily AI questions (optional, needs an Anthropic API key)

The matchmaker can ask each user one fresh, AI-personalized question per day. The copy is unique per user, but every question maps to a fixed trait schema (`trait_bank`), so answers feed `compute_compatibility()` with no scoring changes — the queue simply gets sharper as people answer.

1. In the SQL Editor, run `supabase/daily-questions.sql` (after `schema.sql`). This creates the trait bank, the per-user `daily_prompts` table, and the `answer_daily_prompt()` RPC — and registers the new traits with the scoring engine.
2. Deploy the generator function and set your Anthropic key ([console.anthropic.com](https://console.anthropic.com)):

```
supabase functions deploy daily-question
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
```

The app calls the function lazily — the first time a user opens the swipe screen each day, their question is generated (personalized from their own profile) and a banner appears. Without the deployed function the app fails soft: no banner, nothing breaks. If generation fails (no key, model error, invalid output), the user still gets the trait's default hand-written phrasing.

### User model (trait scores, interests, portrait)

Essense describes each person with about 30 traits (a 0-100 score plus a 0-1 confidence), a list of specific interests, and a short AI-written portrait. Every answer becomes evidence behind a score, so scores can always be rebuilt. Nobody can read their own scores or portrait: those tables have no client access at all.

1. In the SQL Editor, run `supabase/user-model.sql` (after `daily-questions.sql`). It adds the age range columns and the 21+ rule, moves stored relationship answers onto casual / in between / serious, and creates the trait catalog and user model tables.
2. Deploy the seeding function, which builds each person's first trait scores when onboarding finishes:

```
supabase functions deploy seed-user-model
```

The scoring rules live in `supabase/functions/_shared/userModel.ts` and the catalog in `supabase/functions/_shared/traits.ts`; both are covered by `tests/userModel.test.ts`.

### Daily questions (10 a day)

Each person gets 10 fresh questions a day: 4 aimed at whatever Essense knows least about them, 2 open-ended story prompts, 2 quick one-tap picks, a follow-up on something they said before, and a wildcard. The AI writes them from the person's portrait; anything that repeats a recent question, touches a blocked topic or doesn't fit its slot is swapped for a hand-written fallback, so a full set always arrives. Tap and slider answers update trait scores immediately. When all 10 are answered, one more AI call reads the open answers and rewrites the person's portrait. That is two AI calls per person per day.

Voice answers use the phone keyboard's own dictation, so no audio ever reaches the server.

1. In the SQL Editor, run `supabase/daily-sets.sql` (after `user-model.sql`).
2. Deploy the function (it uses the same `ANTHROPIC_API_KEY` secret):

```
supabase functions deploy daily-set
```

Without the key, every question comes from the hand-written fallbacks and open answers wait unread. The older one-question `daily-question` function is no longer used by the app.

### Date of birth

Sign-up asks for a birthday, not an age. In the SQL Editor, run `supabase/birthdate.sql` (after `daily-sets.sql`). It adds `profiles.birthdate`, sets `age` from it on every save (refusing anyone under 21), and schedules a daily job that updates ages as birthdays pass.

## How the pieces map to the design decisions

- `lib/questions.ts` — the ~28-question onboarding bank (values/lifestyle, interests, personality), with skippable flavor questions.
- `lib/compatibility.ts` — TypeScript reference implementation of the blended compatibility score. The actual scoring used by the app happens server-side in `compute_compatibility()` (schema.sql) so it can't be tampered with client-side; keep both in sync if you change the model.
- `supabase/schema.sql` → `build_queue()` — the curated daily deck: pre-filters by gender/seeking + city, ranks by compatibility, caps how many users can see the same profile per day, and reserves a couple of slots for lower-exposure profiles so attention doesn't concentrate on a few people.
- `supabase/schema.sql` → `get_match_reveal()` — the only path by which a user's name and physical description are ever exposed to someone else, and only after a mutual match.
- `components/SwipeCard.tsx` — the pre-match card (age, neighborhood, bio, interests, teaser, score — deliberately no name/appearance).
- `components/MatchModal.tsx` — the reveal moment.

## What's not done yet

This is a functional skeleton, not a finished product. Known gaps, roughly in the order you'd probably want to tackle them:

- **Location filtering is city-string matching**, not real radius/distance (schema.sql has lat/long columns ready for a proper `earthdistance`/PostGIS-based radius query later).
- **No profile editing UI** after onboarding.
- **No push notifications** for new matches.
- **No date-venue suggestion or day-of outfit prompt** (both were in the concept doc's roadmap, not yet built).
- **No content moderation / reporting / blocking.**
- **No account deletion flow**, no payments/subscription tiers (freemium swipe limits were part of the plan — not implemented).
- **Identity verification / anti-catfishing** was flagged as an open question in the concept phase and still is.
- **IRL safety features** (check-ins, SOS, mandatory public venues) were explicitly deferred in the concept doc — worth revisiting before any real users meet up through this.
- The SQL `compute_compatibility()` doesn't yet implement the "adjacent answer" partial-credit table that `lib/compatibility.ts` has (see the comment in schema.sql) — minor scoring divergence between the two.
- This hasn't been run against a live Supabase instance or a real device/simulator yet. Expect first-run debugging, especially around RLS policies and the RPC function signatures.
