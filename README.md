# Highfive 2.0

One repository for the Next.js web app, Capacitor iOS app, and an offline interactive demo. The demo resets on reload. Connected mode uses your existing Highfive Supabase project.

## Quick test on a Mac

Install Node.js 22.12 or newer (tested with Node 24). From this folder run:

```sh
npm ci
npm run preview
open preview/index.html
```

Open **Compete** to create a practice round with multiple goals. Pick dates, review and lock, submit a note or photo/video for each goal or mark it missed, vote on each simulated peer goal, and inspect results. This demo does not invite real friends, store uploads or evaluate evidence. Simulated peer votes are preset. Avoid real private content here.

## GitHub

This revision is based on arden-q/highfive at commit 613b5b232cddc8bb3830f20270f0b654512670ba. If you already have a clean checkout of this exact revision, use the companion patch from your Downloads folder instead of copying files one by one.

```sh
git status --short
git rev-parse HEAD
git switch -c highfive-2
git apply --check ~/Downloads/Highfive-2.patch
git apply --index ~/Downloads/Highfive-2.patch
git diff --cached --stat
```

If the status shows local edits or the patch check fails, stop and reconcile the changes first. After the staging and build checks, review the diff before committing. These are optional manual publication commands:

```sh
git commit -m "Add daily planning, private journal, multi-goal competitions and iOS"
git push -u origin highfive-2
```

Open a pull request for review. The ZIP is the entire updated source tree. If using it instead, copy its contents into a new branch at the repository root, including hidden files. Do not put the ZIP or an extra nested folder into GitHub. Do not commit credentials, dependencies or generated build output.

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
- src/components/MultiRound.tsx handles real competitions. PeerReview.tsx retains the original one-commitment rounds. The Feed link is at the top of Compete.
- mobile contains the iOS entry, routing and Supabase client. CompetitionDemo.jsx implements the practice experience. ios contains the Xcode project and Keychain bridge.
- database contains reviewed-in-isolation SQL proposals. tests contains simulated browser and PostgreSQL checks.
