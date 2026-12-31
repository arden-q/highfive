# Highfive 2.3

One repository for the Next.js web app, Capacitor iOS app, and an offline interactive demo. The demo resets on reload. Connected mode uses your existing Highfive Supabase project.

## What changed in 2.3

Today combines a week picker, top priority, list or timeline, editable habits, and shortcuts to the existing garden, competitions, feed and private journal. Use the sliders beside the greeting to reorder or hide sections and adjust the daily focus target (60 minutes by default). Habits and layout save with your private planner. No new migration is required for this release.

The rings show completed tasks, minutes from new completed focus sessions on this device, and personal goals with a check-in or completed linked task on the chosen date. Checking off a Journal habit never reads or shares an entry.

## What changed in 2.2

Light mode is the default on a new device. Existing theme choices carry over. Tap the profile icon at the top of any main tab to find Focus, Friends, Activity, Profile and Settings. Choose graphite dark mode in Settings.

Today highlights the first starred task by scheduled time, then the first high-priority task, then the next open task. Tap its title to edit, start a focus session for its planned duration or mark it done. Tap the progress ring for daily review. Plan opens the schedule. This visual update requires no new database objects.

## Social feed and garden

Open **Feed** to post a text update, filter by recent authors or wins, leave a comment or send a Highfive. The preview uses fictional profiles. The connected app reads the latest 50 visible posts from you and the accounts you follow. The feed filters your blocked accounts. Post visibility on other screens depends on your existing Supabase policies.

In **Goals → Achievements**, select a plant to see its goal. Milestones grow buds and completed goals bloom. A flower links to the matching achievement. Reopening or removing a goal changes its plant. The garden is generated from your current goal data.

## Try Goals

Open **Goals → Discover** and choose a template or the monthly challenge. Edit milestones, set your weekly commitment and optionally schedule the first week in Today. Under **My goals → More**, adjust the plan, add a personal reward, invite a partner or finish the goal. In **Achievements**, preview the information you want to share or export a card. Personal milestone updates no longer generate feed posts. Prior posts remain unchanged.

The planner stores private before and after thumbnails, reflections, rewards and future messages. A future message is hidden in the interface until completion. It is not encrypted or time-locked. See [setup notes](START-HERE.md) for the optional partner integration.

## Quick test on a Mac

Install Node.js 22.12 or newer (tested with Node 24). From this folder run:

```sh
npm ci
npm run preview
open preview/index.html
```

Open **Compete** to create a practice round with multiple goals. Pick dates, review and lock, submit a note or photo/video for each goal or mark it missed, vote on each simulated peer goal, and inspect results. This demo does not invite real friends, store uploads or evaluate evidence. Simulated peer votes are preset. Avoid real private content here.

## Get the current release

Highfive 2.3.0 is on `main`. To try it from a fresh checkout, run the following commands before the quick test above.

```sh
git clone https://github.com/arden-q/highfive.git
cd highfive
```

If you already have a clean checkout, run `git switch main` followed by `git pull --ff-only origin main`. Save any local edits first.

## Test reminders and the Lock Screen

Open **Today** and tap the bell to preview the controls. The browser demo uses fictional tasks and resets when reloaded. For actual alerts and the widget, follow the [iPhone setup and test guide](IOS-REMINDERS.md). Task names are hidden by default.

## Connected web and iOS

Review [START-HERE.md](START-HERE.md) before enabling the new features. This is an upgrade for an existing Supabase schema. Without the corresponding database changes, signed-in planning and competitions will be unavailable.

Create a local, untracked environment file using the example below. Supply the corresponding values separately in Vercel. Never use a service role or secret key.

```sh
cp .env.example .env.local
```

After entering your public configuration, run:

```sh
npm run build
npm test
npm run dev
```

For iOS on macOS run:

```sh
npm run ios
npx cap open ios
```

The iOS command builds and syncs the connected bundle. Choose a signing team and unique bundle identifier in Xcode. Run on a simulator or device. The Xcode target requires a sync first. The ZIP contains source, not a signed IPA.

## Code map

- src/app contains Today, Goals, Focus, Challenges, Feed, Journal, social, profile, settings and auth routes.
- src/components/daily contains the shared planner, private journal, goal linking, scheduling and save logic.
- src/components/MultiRound.tsx handles real competitions. PeerReview.tsx retains the original one-commitment rounds. Feed has a dedicated bottom tab.
- mobile contains the iOS entry, routing and Supabase client. CompetitionDemo.jsx implements the practice experience. ios contains the Xcode project and Keychain bridge.
- database contains reviewed-in-isolation SQL proposals. tests contains simulated browser and PostgreSQL checks.
