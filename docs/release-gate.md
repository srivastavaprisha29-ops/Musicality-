# MVP release gate
Keep PR #1 in draft until automated checks and real-service browser checks pass.
- Verify email confirmation, login, recovery, logout and session restoration.
- Use three controlled accounts: A and B exchange messages; C cannot read them. Verify anonymous access is denied.
- Verify opt-in discovery, opportunity publishing/removal and hiding a profile.
- Verify mobile layout and audio controls.
- Record date, tested commit and pass/fail for each check; do not record passwords or tokens.
- After merge, repeat checks on GitHub Pages and verify deployment status.
Static SQL assertions are not proof of live RLS enforcement. No production migration is needed for this test-only batch.
