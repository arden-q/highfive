# Deployment checklist

## 1. Inspect first

Run database/inspect.sql read-only on the target project. Review output privately. Compare the existing schema, RLS, grants, publications, RPCs, triggers and buckets to your own migrations. No production schema export or credentials were available for this build. The original Highfive schema, authentication settings, goal-proofs bucket, profile data and policies are prerequisites, not included as a database dump. Back up the database before changes.

## 2. Stage only the necessary changes

These files propose new objects and deliberately do not replace existing ones. If a name is already present, inspect it and reconcile it before proceeding. Skip previously installed matching files. Use the following order on an isolated staging copy.

1. database/proposal.sql adds personal plan and journal tables. RLS scopes reads and writes to the authenticated owner. Entries remain separate from feed posts. Account deletion cascades from auth.users.
2. database/adapter.sql adds two security-invoker functions. Edits require the same session owner and a matching plan revision. Wait for Saved before leaving. Preserve a draft manually if another device causes an unresolved conflict. Journal history loads in one request and there is no durable offline queue. Exclude private data from public publications, analytics, logging and session replay. Database administrators can bypass RLS.
3. database/review.sql adds the original single-commitment review model and the group membership helper used by the next file. Previously configured single-commitment reviews remain accessible under the group board.
4. database/multi.sql adds contests, locked goal lists, evidence and ballots. Multiple date ranges may coexist in one group. It infers membership through existing competition goal records. Any existing group member can schedule a round. The code follows the existing open invitation model. Verify who can join, block handling and group membership enforcement before exposing real evidence. Enforce membership on the server for invitation-only groups. Do not assume a hard-to-guess code is an access policy.
5. database/media.sql is optional for photo/video evidence. It creates a separate private hf-round-proof bucket. Inspect all existing storage policies first for overlapping grants. Confirm authorized reads, cross-group denial, size/type restrictions, account cleanup and orphan cleanup. Test with real staging accounts before release. Written proof and missed declarations do not need this bucket.

6. Optional for 2.1 only, database/partners-2.1.sql adds hf_goal_partners with RLS, revokes client table access and grants only authenticated callers access to the hf_partners function. Verify UUIDs, unique usernames, goal ownership, milestone status, mutual follows and blocked_users columns against the live schema before staging. Verify the function owner and privileges. Test two mutual followers and an outsider. An invite exposes the goal title. Acceptance exposes milestone counts and completion. Check disconnect, unfollow and block behavior. A block hides invitations and progress while active. Messaging works independently of this migration.

### Feed in 2.1

This update includes no schema changes. Check feed_posts with a nullable goal_id, post_comments, post_highfives, profiles, follows, blocked_users, content_reports and goal_proofs against the existing policies. Verify author-only inserts and deletes, audience restrictions, blocked accounts, comments and reactions using separate staging accounts. Feed filters are presentation controls. RLS must protect the underlying data. Text updates and confirmed achievement posts use feed_posts with goal_id set to null. No journal data is requested by Feed.

### Goals in 2.1

The existing planner and adapter support goal actions and private keepsakes without additional columns. Verify that hf_daily_plans is owner-only and keep its JSON out of logs. Test saving a goal, editing Today, reloading and switching accounts. A goal and its planner update are separate writes. If a revision conflict occurs, reload and restore the missing actions or keepsakes.

AI suggestions are optional. An available on-device model is preferred. For server drafts set HF_GOAL_MODEL to a supported model ID and AI_GATEWAY_API_KEY in the server environment only. Configure NEXT_PUBLIC_SITE_URL with your trusted HTTPS app origin for iOS. A signed-in request sends the goal title to the configured provider. Review provider data handling and configure spending limits and throttling before enabling. The included per-user cooldown is local to each server instance. An editable starter plan is available without a provider.

Do not weaken RLS to resolve an error. The new migrations do not change the existing goals tables or their policies. Check that the existing avatars bucket permits intended public reads and owner-only writes by UUID prefix. Keep goal-proofs private. Failed upload batches can leave unreferenced objects. Add a cleanup job and verify account deletion before production.

## 3. Connected behavior

- Today opens first. Plan shows the schedule, conflicts, earlier tasks and weekly review. Linked actions use personal goals and milestone counts. Completing a private task does not post to Feed or complete a competition.
- Journal supports multiple dated entries, free writing, search and reflection. To remove a saved entry use Trash. Empty edits do not erase the last saved text.
- Use Compete to create or join a group. Select the group, schedule a period, and lock a distinct list of goals. The schedule uses the creator’s local dates and ends at midnight after the last day. Members can lock goals up until the proof deadline, including during a current-week round. This is a flexible enrollment model. If you want a strict pre-start cutoff, agree on the cutoff before deploying an alternative enrollment policy.
- Each user submits proof once for the set. The interface requires every goal to have a description, media or a missed declaration. The database enforces per-slot uniqueness and deadlines. Partial records from alternative clients appear as missing proof. Users may withdraw irreversibly before the deadline. The old goal proof workflow remains separate.
- Refresh to load changes. Voting runs for 24 hours following the proof period. Each eligible peer can vote once per submitted goal. No self-votes. Abstentions are excluded. Ties, skipped goals and no decisions stay explicit. Individual ballots are visible to their voter until close and accessible to eligible participants after close. The screen shows totals. The preview advances immediately for testing and supports repeating periods. In connected mode schedule a new round for the next period.
- The mobile client uses hash navigation and Keychain storage for the session. Test login, sign-out, account switching, backgrounding, photo and microphone prompts, proof links, deletion, keyboards and accessibility on hardware. Confirm email sign-up redirects with the configured web origin. The iOS native target has not been compiled, signed or tested on a device here.

## 4. Reproduce the checks

npm test runs TypeScript and disposable PostgreSQL checks for privacy, timing, multi-goal votes, simulated storage RLS, conflict handling and cross-account denial. Browser checks require Python Playwright with Chromium installed. CHROME can point to an executable. Only use dummy configuration in an isolated test copy. The following builds overwrite generated bundles, so restore your real environment and rerun the connected builds before distribution.

```sh
export NEXT_PUBLIC_SUPABASE_URL=https://placeholder.invalid
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-test-only
npm run build
npm run ios
npm run preview
npm test
python3 tests/preview.py
python3 tests/flows.py
```

Start npm run start in a separate terminal with the same test settings. Then run NEXT_TEST_ORIGIN=http://localhost:3000 python3 tests/flows.py. These browser tests intercept fixture requests. They cannot validate your live policies, iPhone behavior or real media uploads.
