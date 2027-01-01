# Your steps, in order

Only you can do these, because they touch your live app, your accounts or your money. Each one is click-by-click. Where a step needs Terminal, copy the whole grey block, paste it into Terminal and press Enter.

## Start today (these take days to clear)

### A. Google Play developer account ($25 one time)
1. Go to play.google.com/console/signup and sign in with the Google account you want to own the app.
2. Pick **Yourself** (personal account). Pay the $25 and finish identity verification (Google asks for an ID; approval can take a few days).
3. Heads up: new personal accounts must run a **closed test with at least 12 testers for 14 days in a row** before the app can go to production. Start lining up 12 friends with Android phones now. This is the longest wait in the whole launch.

### B. Apple Developer Program ($99 a year)
1. Go to developer.apple.com/programs/enroll and sign in with your Apple ID (turn on two-factor sign-in if asked).
2. Enroll as an **Individual**. Your legal name will show as the seller on the App Store. (An organization account shows a company name but needs a D-U-N-S number, which takes longer.)
3. Pay the $99. Approval usually takes a day or two.

### C. A support email
The app, the privacy policy and the store listings say **support@essense.app**. Either set up that inbox, or tell me the address you want and I'll change it everywhere.

## When you wake up: go live with the new version

### 1. Look at the changes and merge
1. Open the pull request link I sent.
2. Scroll through the screenshots in the description.
3. Click **Merge pull request**, then **Confirm merge**. Vercel rebuilds the website in a couple of minutes.

### 2. Run the new database script
1. On GitHub, open `supabase/launch.sql` and click the copy icon at the top right of the file.
2. In Supabase, open your project, click **SQL Editor**, then **New query**.
3. Paste, click **Run**. Wait for "Success".

### 3. Deploy the new server functions
Open Terminal (Command + Space, type Terminal, Enter), paste this whole block and press Enter:
```
export PATH=/opt/homebrew/bin:$PATH; cd ~/essense-blind-date && git pull && for f in home date delete-account daily-set; do npx -y supabase functions deploy $f --project-ref adiyaauqxtlzlgbssjoc; done && npx -y supabase functions deploy propose-dates --no-verify-jwt --project-ref adiyaauqxtlzlgbssjoc
```
If it asks you to confirm, type **y**. When each one says "Deployed Functions", you're done.

### 4. Run matching once a day
1. In Supabase, click **Integrations** in the left sidebar, then **Cron**, and enable it if asked.
2. Click **Create job**. Name: `propose-dates`. Schedule: `0 15 * * *` (10 AM Atlanta time every day).
3. Type: **Supabase Edge Function**. Function: **propose-dates**. Method: POST.
4. Under headers, add `Authorization` with the value `Bearer ` followed by your **service_role** key (Project Settings → API). Save.

### 5. Add date spots
1. In Supabase, click **Table Editor**, then the **venues** table, then **Insert row**.
2. For each place: name, area (one of the areas in the app, like Old Fourth Ward), address, kind (coffee, bar, restaurant or activity), and tags (interests it suits, like `{live music,cooking}`).
3. Aim for 15 to 25 public places you'd happily send a friend on a first date, spread across town.

### 6. Check the sign-in problem is gone
1. On Vercel, open the project → **Settings** → **Environment Variables**. Make sure `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are set for **Production**. If you change either one, go to **Deployments** and click **Redeploy** on the newest one.
2. In Supabase, check the project isn't **paused** (free projects pause after a week without use; the dashboard shows a **Restore** button if it is). A paused project was the most likely cause of "couldn't reach the server".
3. In Supabase, click **Authentication** → **URL Configuration**. Set **Site URL** to `https://essense-blind-date.vercel.app` and add `https://essense-blind-date.vercel.app/**` under **Redirect URLs**, so confirmation and password reset emails open the right page.
4. Open essense-blind-date.vercel.app in a private window and sign in. If it still fails, the message now says exactly why. Send me a screenshot.

## Build the phone apps (after A and B are approved)

### 7. Expo account (free)
1. Go to expo.dev and sign up.
2. In Terminal:
```
export PATH=/opt/homebrew/bin:$PATH; cd ~/essense-blind-date && npx -y eas-cli login && npx -y eas-cli init
```
3. On expo.dev, open the **essense** project → **Environment variables**, and add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the same values as Vercel) for **production** and **preview**.

### 8. iPhone build and TestFlight
```
export PATH=/opt/homebrew/bin:$PATH; cd ~/essense-blind-date && npx -y eas-cli build --platform ios --profile production --auto-submit
```
It asks you to sign in to your Apple account and lets Expo handle certificates (answer **yes**). When it asks about a **push notifications key**, answer **yes** too, so the app can tell people about new dates. About 20 minutes later the build shows up in App Store Connect → TestFlight. Install it on your phone with the TestFlight app.

### 9. Android build and closed test
```
export PATH=/opt/homebrew/bin:$PATH; cd ~/essense-blind-date && npx -y eas-cli build --platform android --profile production
```
When it finishes, download the `.aab` file from the link it prints. In Play Console: **Create app** → then **Testing → Closed testing → Create track**, upload the file, add your 12 testers' emails, and start the 14 days.

### 9b. Android notifications (Firebase, free, about 10 minutes)
Without this, Android phones still get the outfit and reveal reminders, but not "we found someone" or "it's a date".
1. Go to console.firebase.google.com, click **Create a project**, name it `Essense`, and turn Google Analytics off.
2. Click the Android icon to add an app. Package name: `com.essensedating.app`. Click **Register app**, then **Download google-services.json**.
3. Put that file in your `essense-blind-date` folder (next to `app.json`). The build picks it up by itself.
4. Back in Firebase: gear icon → **Project settings** → **Service accounts** → **Generate new private key**. Keep that file private.
5. On expo.dev, open the **essense** project → **Credentials** → **Android** → `com.essensedating.app` → **FCM V1 service account key** → **Add**, and upload the private key file.
6. Build Android again (step 9).

### 10. Store listings and review
Everything to paste is in `docs/STORE_LISTING.md`: name, description, keywords, privacy answers, age rating, and notes for the reviewer. Before submitting, set up the demo account with `supabase/review-demo.sql` so reviewers can see a date card.
