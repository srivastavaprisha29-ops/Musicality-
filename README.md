# Musicality

A music-first discovery and collaboration prototype built with HTML, CSS, and vanilla JavaScript.

[Demo URL](https://srivastavaprisha29-ops.github.io/Musicality-/) · [Authentication PR #1](https://github.com/srivastavaprisha29-ops/Musicality-/pull/1)

## Implementation status

The default branch is `main`. PR #1 (`feat/supabase-accounts`) is an open draft and has **not been merged**. Its features are not part of `main`.

| Area | Implemented on `main` | Added by PR #1 |
| --- | --- | --- |
| Discovery | Fictional individual, band, and organization profiles; category filters and text search including name, genre, and city | Still uses the same sample data |
| Opportunities | Hardcoded sample listings and reply UI | Still sample listings |
| Authentication | None; hardcoded Prisha identity | Supabase email/password signup, login, logout, confirmation handling, and password recovery; signed-out account dialog |
| Personal profile | Editable fields saved in browser `localStorage` | Supabase `profiles` row keyed by the authenticated user's ID |
| Saved profiles and messages | Browser-local demo data; messages are never delivered | Remain browser-local, with storage keys scoped to each account; no cross-device sync |
| Audio | 24-second synthesized Web Audio API demo | Unchanged; no Spotify audio |

Both versions are static browser applications with a responsive charcoal-and-lime interface. Neither implements Next.js, Spotify OAuth, database-backed public discovery, or real-time messaging.

## Files

- `index.html`: application shell, navigation, player, and dialogs.
- `style.css`: styling and responsive layouts; imports Google Fonts.
- `app.js`: sample data, discovery/search, opportunities, local demo conversations, and synthesized audio.
- **PR #1 only:** `auth.js` implements account/session handling and profile queries; `supabase/schema.sql` defines the profile table and access policies. Its `index.html` loads Supabase JS 2.99.1 from jsDelivr.

## Run locally

From the repository root:

```sh
python3 -m http.server 8000
```

Open [http://localhost:8000/](http://localhost:8000/). No package installation or build step is required. On `main`, profile edits, saved profiles, and demo conversations belong to the browser/origin; clearing site storage removes them.

For GitHub Pages, publish `main` from `/ (root)`. A repository change alone does not verify the deployed site's current version.

## PR #1: configuration and verification required

The PR contains client integration code and SQL; their presence does not establish that the external Supabase project is configured or working.

1. Confirm the public project URL and publishable key in the PR's `auth.js` target the intended project. Never put a secret/service-role key or database password in browser code.
2. Run the PR's `supabase/schema.sql` in that project's SQL Editor. It enables row-level security, revokes anonymous table access, and defines owner-only SELECT, INSERT, and UPDATE policies. Profiles are private account records, not public discovery entries.
3. Enable Email authentication and email confirmation. Set the Site URL and allowed Redirect URL to `https://srivastavaprisha29-ops.github.io/Musicality-/`. Add `http://localhost:8000/` when testing locally; confirmation and recovery redirects use the current origin/path.
4. Configure email delivery/SMTP for public signup and verify delivery limits. Confirm the pinned SDK CDN is reachable.
5. Test signup, confirmation links, login, session restoration after refresh, profile persistence, logout, and password recovery against the real service. Use two accounts to verify isolation; test that anonymous requests and another user's direct database requests cannot read or modify a profile.

The PR reports passing JavaScript syntax checks and mocked behavior checks. It also reports blocked browser testing; live email/auth/database flows and RLS enforcement remain unverified. This README update does not validate those services.

Legacy unscoped localStorage data is not migrated into PR #1 accounts. Its account-scoped saved profiles and conversations remain local demo data, not server-side private messaging.

## Remaining work

Public profile discovery with explicit visibility controls, secure database-backed messaging, Spotify integration and genuine audio previews, advanced collaborator matching, and recruitment/organization dashboards.
