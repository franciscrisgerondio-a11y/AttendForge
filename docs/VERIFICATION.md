# Pilot release checklist

This release is built for local evaluation. Do not mark a school live until it has passed the checks below with the intended deployment and consent process.

## Automated local coverage

- Fourteen Node tests exercise ownership activation, invitations, assigned groups, privilege boundaries, transfers, session integrity, retries, offline revalidation, backup restoration, corrupted ciphertext rejection, analytics, CSV sanitization and the scheduled Google identity exchange with test doubles.
- A network-disabled Chromium session fills the wizard, compares permissions, previews a restricted role, changes layout, adds a student, generates a QR card and scans its image. It downloads a CSV and a generated ZIP, checks that the public web folder excludes sample students and owner details, reloads a saved project, and checks a phone viewport. Axe samples the six builder steps against WCAG 2 A and AA rules plus WCAG 2.1 AA tags.
- The local Cloudflare runtime executes the actual generated Worker with temporary test keys and a simulated Firebase public key endpoint. It exercises audience rejection, owner initialization, rollback and two competing inserts.
- Wrangler dry run bundles the Worker without deploying. npm audit checks the JavaScript dependency tree. Repeat checks whenever code or dependency versions change.

## Before any live use

- [ ] Confirm the institution controls the Firebase project and Cloudflare account. Enable appropriate account recovery and two-step verification. Keep a separately secured administrative recovery route. Select only free plans and check current quotas.
- [ ] Review the institution’s student data policy, retention period, data location, vendor terms, privacy notices, export handling and lawful basis. Run a privacy assessment. Never use a shared administrator account.
- [ ] Verify the OAuth web client, authorized domain, audience and branding. Confirm that a stranger cannot claim ownership, that a revoked invite fails and that an ordinary role cannot change permissions. Test ownership transfer and infrastructure handover separately.
- [ ] Confirm a healthy first scheduled OAuth exchange in Google’s dashboard. Test webhook delivery with fictional deployment details. Test failure notifications without exposing secrets. Check worker CPU and request budgets. Verify the grant remains valid after the next scheduled exchange.
- [ ] Test real cameras and physical QR cards under classroom lighting, low connectivity and device lock. Verify disabled and expired credentials, a closed session, concurrent scans and a school holiday. Verify the first page loads after a cold browser start.
- [ ] Test offline capture in the intended browser with persistent storage, reauthentication and interruptions. Prepare devices in advance. Staff should verify the person presenting a printed card. A copied QR image alone cannot establish physical presence.
- [ ] Rehearse backup, passphrase recovery, clean restoration and a rollback. Keep the editable project package and credentials separate. Verify the totals against a manually checked roster.
- [ ] Check keyboard navigation, color contrast, screen readers, motion preferences, zoom, mobile reflow and print output in each custom theme. Commission a security assessment before using real student records. Retest after every material change.

## Current limits

- No live deployment, real Google grant, actual scheduled month, physical scanner, Windows installation or independent accessibility/security audit has been verified in this build. Zero audit findings in the npm snapshot do not attest to the safety of all application code or the Rust or deployment toolchains.
- Roles support 16 action switches, 3 dashboard widgets and group access. There are no nested department or campus hierarchies. Read access permits a person to copy data they can see. The export permission governs the built-in export workflow. Server-side staff changes apply to subsequent requests. Previously displayed records cannot be recalled. Firebase ID tokens remain valid until expiration unless access is separately removed in the tracker.
- Use 200 or fewer rows in each import. The UI lists the most recent 250 sessions and up to 5,000 report records per date window. Narrow large date ranges before loading. The pilot uses a single school database per Worker and synchronous transactions. Device clock review, high-volume load testing and automated quota polling remain outstanding. No capacity of 1,000 students is guaranteed.
- One schedule per project, multiple manually opened sessions, four finalized attendance statuses, one arrival and departure per student per session. Nested academic-year management, custom fields, automated holidays, half days, early departures, recurring timetable creation, custom status formulas and automatic closing are future work.
- The encrypted data backup covers rosters, QR credentials, sessions and marks. It excludes staff identities, audit records, roles and cloud secrets. Restore requires the same project ID and an empty student database. The API limits request payloads to 3.5 MB. Test backup size before relying on restore. Back up independently through your provider when possible. The app has no automatic off-site backups.
- The maintenance check verifies a Google token exchange and the dedicated account's identity. It cannot test an interactive sign-in or guarantee that Google will count every exchange for inactivity policies. Reauthorization, provider outages, account suspension and quota exhaustion can require human intervention. The maintenance account itself needs continued institutional stewardship.
- No automatic cross-provider failover, universal self-healing, automatic database migrations, independent tamper-proof logs, complete ASVS review, App Check deployment or exhaustive WCAG 2.2 AA coverage. The deployment assistant requires Node, first-time account setup and online provider authorization.

## Provider references

- [Google OAuth client management](https://support.google.com/cloud/answer/15549257)
- [Google offline authorization](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Firebase authentication token validation](https://firebase.google.com/docs/auth/admin/verify-id-tokens)
- [Firebase Hosting live channels](https://firebase.google.com/docs/hosting/manage-hosting-resources)
- [Firebase Hosting free usage](https://firebase.google.com/docs/hosting/usage-quotas-pricing)
- [Cloudflare Worker limits](https://developers.cloudflare.com/workers/platform/limits/)
- [SQLite Durable Objects on the Workers Free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [Cloudflare cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
- [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

