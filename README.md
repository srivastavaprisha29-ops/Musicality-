# Musicality

A collaboration app for musicians, bands, and studios. Signed-in members can opt in to discovery, publish opportunities, and exchange private messages. Saved profiles are stored in the current browser. The built-in player is an original synthesized preview.

## Setup

1. Use the intended Supabase project and apply `supabase/schema.sql` in its SQL Editor. The script can be reapplied and adds private-by-default visibility to existing profiles. Ensure the public project URL and publishable key in `auth.js` match that project.
2. Enable email/password authentication and configure confirmation, recovery redirects, and mail delivery. Set the production Site URL and allowed redirect to the published app URL. For local testing also allow `http://localhost:8000/`.
3. Run `python3 -m http.server 8000` from the repository root and open `http://localhost:8000/`. For GitHub Pages, publish the repository root from the release branch or after merging to `main`.

## Before releasing

- Confirm signup, confirmation, password recovery, login, logout, and session restoration with the configured service.
- With two accounts, confirm profiles start private. Make one discoverable, publish an opportunity, then use the other account to find the profile, reply, and exchange messages. Refresh Messages to pick up new replies.
- With a third account, verify database reads cannot return the first two users’ messages. Confirm logged-out requests cannot read app data. Hide the publisher’s profile and verify the directory and opportunity disappear for the other account.
- Repeat the smoke test on the published URL. Verify mobile layout and the demo audio player.

The app fetches the most recent 200 messages on opening or refreshing Messages. Profile discovery and opportunity listings use the Supabase project’s configured row limit.
