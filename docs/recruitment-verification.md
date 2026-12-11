# Recruitment release gate

Apply migrations 002, 003, 004 in order to staging before production. Use three distinct test accounts A (owner), B (applicant), C (unrelated).

- A publishes a paid opportunity; B applies; C cannot read B's application.
- B cannot accept their own application; C cannot decide it; A can accept or decline pending applications only.
- B can withdraw a pending application, but cannot change a terminal decision.
- Duplicate applications, self-applications, and applications to closed listings must fail.
- B cannot edit A's listing; A can edit, close and reopen it.
- A private applicant remains private; notes are visible only to applicant and owner.
- Verify account switching and reload persistence in a real browser.

Static assertions do not prove live RLS. Do not release before live checks pass. Project rooms and invitations are separate future features.
