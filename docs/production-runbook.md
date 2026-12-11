# Production release runbook

Do not merge the integration branch until both MVP regression and Database integration pass on the same head commit.

## Staging
1. Provision a separate Supabase project, configure email confirmation and allowed redirect URLs.
2. Apply baseline schema only on a fresh database, then migrations 002 through 008 in numeric order. Stop on any error.
3. Use staging publishable credentials in a staging deployment; never expose service-role credentials.
4. Create three test accounts and execute docs/release-gate.md and docs/recruitment-verification.md.
5. Test private and shared audio with real files, signed URL expiry, blocked accounts, report submission, project membership and archive behavior.
6. Record exact commit, migration results and browser/device evidence.

## Production
1. Confirm backup and recovery availability; record current deployed SHA and schema state.
2. Apply only outstanding migrations in order using SQL Editor. Do not rerun already-applied non-idempotent migrations.
3. Verify policies and three-account workflows before merging.
4. Merge only after CI and staging acceptance; verify Pages deployment and real email confirmation.
5. If frontend smoke fails, revert deployment to previous SHA. Database rollback requires a separately reviewed recovery plan; do not drop tables containing user data.
6. Publish v1.0.0 only after production smoke passes.

## Known limitations
Moderator review requires an explicitly provisioned moderator account. Report resolution does not automatically suspend accounts. Signed audio URLs remain usable until expiry. Project membership does not yet support invitations or removal. The disposable PostgreSQL harness is not a substitute for Supabase service testing.
