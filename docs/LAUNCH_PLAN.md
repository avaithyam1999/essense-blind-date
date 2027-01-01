# Essense launch plan

Goal: Essense live on the App Store and Google Play, Atlanta only, 21+.

## Where the app stands (January 1, 2027)

**Built and in this branch**
- New look: Fraunces + Inter type, a cream "day" mood and a candlelit plum "night" mood, spring-loaded buttons, haptics, staggered fade-ins.
- Sign-up: one question per screen for the basics (name, birthday with live 21+ check, gender, who you'd like to meet, age range steppers, Atlanta area).
- The interview: 5 short chapters that switch format every few cards (this-or-that duels, scenario picks, five-stop vibe scales, finish-the-sentence, a few real stories, the interest cloud, availability) and end with a constellation moment. Progress is saved on the phone. Answers feed the existing AI read (seed-user-model) with no server change.
- The look: chips only (hair, eyes, style, energy, optional height and build). No photos, never race or ethnicity.
- Today screen: your date (if there is one), today's questions, and a "day 3 of 5" path to your first date.
- The date card, start to finish: proposal with a friend-style description, shared interests and an answer-by time, accept or decline with a reason, confirmed with countdown and venue, outfits 2 hours before, name reveal 15 minutes before with check-in, feedback after, and a 24-hour chat to swap numbers when both want a second date. Unanswered proposals expire, and a date that falls through gets a kind note instead of vanishing.
- No-shows: the first is forgiven, the second closes the account, and it only counts when the other person never checked in.
- An optional 7 PM daily reminder (a local notification, no server needed).
- Date notifications: a push when we find someone, when it's a date, and when you both want round two; reminders on the phone 2 hours before (outfit) and 15 minutes before (the name reveal). The app asks permission right after you say yes to a date.
- Daily questions: one card at a time, two-option questions shown as big this-or-that cards, a reply line after each answer, a finish screen. On the server, every trait now has playful one-tap fallbacks instead of "X: where do you land?" sliders, and the AI has concrete rules and examples for writing fun questions.
- Matching (new `propose-dates` function): eligibility from the existing user model, mutual gender and age preferences, casual vs serious, blocks, no repeat pairs, a shared free time at least a day out, AI-written cards with a fallback.
- Safety center: call 911, share your date with a friend, report a date (reporting cancels it and blocks the person), first-date tips.
- You: pause dates, contact, privacy policy, terms and community guidelines, sign out, delete account (in the app and at /delete-account on the web).
- Sign-in fix: the app now cleans the server address it was built with, says plainly when the build is missing its settings, and checks the server before blaming your connection.
- Native setup: bundle id `com.essensedating.app` on both stores, icon, Android adaptive and themed icons, splash, Play feature graphic, EAS build profiles.

**Store requirements, checked**
| Requirement | Apple | Google | Status |
| --- | --- | --- | --- |
| Account deletion in the app | 5.1.1(v) | Yes | Done (You → Delete account) |
| Deletion without the app | — | Required web link | Done (/delete-account) |
| Privacy policy URL | Yes | Yes | Done (/privacy), needs a real support inbox and legal review |
| Report and block | 1.2 | UGC policy | Done (report blocks) |
| Age gate | 17+ rating, dating | Mature 17+ / dating declaration | Done (21+ birthday check) |
| AI-generated content checks | 1.2 / 4.x | AI content policy | Blocked-topic filter + fallbacks on questions; cards are checked for length and fall back |
| Demo login for review | Yes | Yes | Template in supabase/review-demo.sql |
| Encryption export question | Yes | — | Declared "no non-exempt encryption" in app.json |

## What still needs doing before submission
1. **Deploy the backend pieces** (your steps in docs/YOUR_STEPS.md): run `supabase/launch.sql`, deploy the `home`, `date`, `delete-account` and `propose-dates` functions, redeploy `daily-set`, schedule `propose-dates` once a day.
2. **Add 15-25 venues** in the `venues` table: public places you'd send a friend on a first date, across the areas in the app. Without venues, confirmed dates show "picking a spot".
3. **A real support inbox.** The app and policies say support@essense.app. Either set that up or tell me the address to use.
4. **Legal review** of the privacy policy and terms (they're written to match what the app actually does, but they're not legal advice).
5. **Test on real phones** with a TestFlight / internal testing build, then submit.

## What can wait for version 1.1
- ID + selfie verification and soft background checks. Until then the terms say plainly that members aren't verified.
- Live location sharing during a date, "propose a different time" as its own flow (today it's a decline reason), no-show auto-ban, inactivity warnings.
- Voice answers through Apple's on-device transcription (keyboard dictation already works and costs nothing).

## Honest notes
- None of this has run against the live Supabase project or a real phone yet. I built the web version and clicked through every screen with a fake server to check the layouts.
- The first week after launch, matching will be thin: people need 5 days of questions before they can be paired. Inviting a first wave of 50-100 people at once helps.
