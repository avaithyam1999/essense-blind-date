# Store listing copy

Everything you'll paste into App Store Connect and Google Play Console.

## Names
- **App name (both stores, 30 characters max):** Essense: Blind Dates
- **Apple subtitle (30 max):** Matched on who you are
- **Google short description (80 max):** No swiping, no photos. Answer fun questions, get one date worth going on.

## Promotional text (Apple, 170 max)
Tired of swiping? Answer a few good questions a day and Essense sets you up with one person worth meeting. Names are revealed minutes before you meet.

## Description (both stores)
Essense is a blind-date app for Atlanta. No swiping. No photos. No endless chatting that goes nowhere.

HOW IT WORKS
• Answer a few fun questions a day. This-or-that, vibe checks, a story now and then. About five minutes.
• Essense gets to know who you really are: how you spend your Saturdays, how you handle a late date, what makes you laugh.
• When we find someone you'd click with, you get a card that describes them the way a friend would. Say yes or pass.
• If you both say yes, we pick a public spot and a time you're both free.
• Two hours before, you share what you're wearing. Fifteen minutes before, you learn their name.

FOR EVERY KIND OF DATING
Casual, serious or somewhere in between. You tell us, and we only pair you with people looking for something compatible.

SAFETY BUILT IN
• Every date is at a public place.
• Share your date with a friend in one tap.
• Check in when you arrive.
• Report a date and you'll never be paired with that person again.

PRIVATE BY DESIGN
Nobody sees a profile of you, and you never see anyone's. We never ask for photos and never ask about race or ethnicity. Delete your account any time.

Essense is for people 21 and older, in metro Atlanta.

## Keywords (Apple, 100 characters, comma separated, no spaces)
blind date,dating,date,singles,atlanta,relationship,match,meet,no swipe,first date,romance,love

## Categories
- Apple: primary **Lifestyle**, secondary **Social Networking**
- Google: **Dating**

## Age rating
- Apple: answer the questionnaire honestly for a dating app (it includes "Dating" and mature themes). It should come out at the highest tier (18+). That's right for a 21+ app.
- Google: complete the content rating questionnaire, and in App content → Target audience pick **18 and over** only. Declare it as a dating app when asked.

## URLs
- Privacy policy: https://essense-blind-date.vercel.app/privacy
- Terms: https://essense-blind-date.vercel.app/terms
- Account deletion (Google asks for this): https://essense-blind-date.vercel.app/delete-account
- Support URL (Apple requires one): https://essense-blind-date.vercel.app/terms (or a page with your support email)

## Apple "App Privacy" answers
Data collected, all **linked to the user**, **not used for tracking**:
- Contact Info → Email Address (App Functionality)
- User Content → Other User Content: answers to questions (App Functionality, Product Personalization)
- Sensitive Info → optional answers about faith or politics (App Functionality)
- Identifiers → User ID (App Functionality)
- Other Data → date of birth, gender, preferences, area of town (App Functionality)
No location, photos, contacts, health, financial info, browsing history or analytics.

## Google "Data safety" answers
- Collects: Personal info (email, name, date of birth, gender), App activity (in-app answers), Messages? **No**.
- Shared with third parties: **No** (Supabase, Vercel and Anthropic are service providers, which Google doesn't count as sharing).
- Encrypted in transit: **Yes**. Users can request deletion: **Yes** (in app and the link above).

## Notes for the reviewer (both stores)
Essense is a blind-date app. There are no photos, no profiles to browse and no messaging before a date, by design.

Demo account: review@yourdomain.com / (password)
This account has finished sign-up and has a date proposal waiting on the Today tab, so you can see the date card, accept or decline it, and open the Safety center. To see sign-up, create a new account (you must enter a birthday showing you're 21+).

Account deletion: You tab → Delete account. Reporting: Safety center → Report this date (reporting blocks the other person). AI is used to write questions and the short description of each person; a filter blocks sensitive topics, and hand-written questions replace anything that fails it.

## Screenshots
Both stores need phone screenshots (Apple: 6.9" iPhone, 1320 × 2868 or 1290 × 2796). Best screens to capture from a TestFlight build, in this order:
1. Welcome ("Blind dates, matched on who you are")
2. A this-or-that question from the interview
3. The date card ("Here's who we think you'd like")
4. It's a date: countdown and place
5. The name reveal
6. Safety center
