# Essense

A swipe-free blind-date app for Atlanta (21+), built with Expo/React Native and Supabase. People answer a few fun questions a day; Essense learns who they are, proposes one date at a time with a friend-style description, picks a public place, shares outfits 2 hours before and reveals names 15 minutes before.

- Launch plan and status: `docs/LAUNCH_PLAN.md`
- Store listing copy and privacy answers: `docs/STORE_LISTING.md`
- The owner's click-by-click steps: `docs/YOUR_STEPS.md`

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
3. You'll land on the Today screen with your first daily questions. Dates are proposed once you (and someone compatible) have 5 days of answers; see `propose-dates` below.

### Populate sample profiles (recommended for testing)

`supabase/sample-profiles.json` has the 20 diverse sample profiles from the prototyping phase. `scripts/seed.js` turns them into real accounts in your Supabase project for testing:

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

This older one-question function is no longer used by the app.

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

### Launch pieces (dates, safety, deletion)

1. In the SQL Editor, run `supabase/launch.sql` (after `birthdate.sql`). It adds venues, date proposals, reports, blocks and pausing.
2. Deploy the functions:

```
supabase functions deploy home
supabase functions deploy date
supabase functions deploy delete-account
supabase functions deploy propose-dates --no-verify-jwt
```

3. Schedule `propose-dates` once a day (Supabase → Integrations → Cron) with `Authorization: Bearer <service role key>`. It pairs eligible people (`supabase/functions/_shared/matching.ts`), picks a shared free time, and writes each person a card about the other.
4. Add public date spots to the `venues` table.

## How the pieces fit

- `lib/interview.ts` — the sign-up interview (duels, scales, scenarios, stories) and how answers are stored for the AI read.
- `supabase/functions/_shared/matching.ts` — who can be paired, scoring, timing, and what each person sees at each stage.
- `supabase/functions/_shared/fallbackBank.ts` — hand-written one-tap daily questions for every trait.
- `components/DateCard.tsx` — the date, from proposal to reveal to feedback.
- `components/ui/` — the design system (type, buttons, choices, fields, progress, night backdrop).

## What's not done yet

See `docs/LAUNCH_PLAN.md` for what's built, what the stores require, and what's planned for 1.1.
