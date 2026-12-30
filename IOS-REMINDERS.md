# Highfive 2.0 for iPhone

This change set targets arden-q/highfive at a8903433ea78b949fefa09891e70a661ffdd7a04. No database migration is included. The existing authenticated planner and its owner-only Supabase RPCs must work before device syncing can be tested. See START-HERE.md for those prerequisites.

## Build on a Mac

1. Open the extracted release folder in Terminal. The updated source is included.
2. Run `npm ci`. Supply the existing project's HTTPS Supabase URL and publishable key in .env.local as in .env.example. Keep secret and service-role keys out of client builds.
3. Run `npm test`, `npm run build`, then `npm run ios`. The last step bundles the web app and syncs Capacitor. Open ios/App/App.xcodeproj in Xcode with the App scheme selected.
4. Sign App and Today with the same development team. Provision app.highfive.daily and app.highfive.daily.Today and enable the group group.app.highfive.daily for both targets under Signing & Capabilities. If using other identifiers, also update capacitor.config.json, both entitlement files and both Swift references to the group. Review the privacy manifests with the rest of the app before submission.
5. Build and run App on a physical iPhone with iOS 16 or later. Open Today, tap the bell, choose reminder timing, enable the widget, and save. Allow notifications when prompted. Hold the Lock Screen, choose Customize, then Lock Screen. Add Highfive below the clock for the list or above it for a count.

## Acceptance checks

- With names disabled, schedule a task and an event several minutes ahead. Confirm the count excludes events. Lock the phone and check generic alerts. Deny notification permission and confirm the app explains how to restore it.
- Enable names and add three tasks, including one starred task. Confirm two names at most, starred tasks first. Complete, reschedule and delete items, waiting for each save. Confirm canceled alerts do not fire and tapping the widget opens Today.
- Verify the next day at midnight, title redaction, a change of account and sign-out. Confirm journal text never appears. WidgetKit controls when the device redraws cached content.
- Reopen Today after editing on another device or changing time zones. Only changes loaded or saved on this phone update its schedule. The widget covers seven local calendar days. Reminders cover the next 60 future starts and deadlines. Choose a lead time shorter than the time remaining. Alerts whose trigger time has passed are skipped.
- The browser preview has fictional data and resets on reload. It illustrates the controls only. Native packaging, signing and notification delivery require device verification.
