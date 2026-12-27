# AttendForge 0.9.0 release verification

## Quick Attendance

Run npm ci and npm run build. Install the matching Playwright engines first. Set CHROME to the browser path if needed. In the full archive run node web-release.mjs to generate and test the static site.

- Run npm run test:quick -- chromium followed by npm run test:camera on the same machine. The second test uses the temporary web ZIP produced by the first. It uses a simulated video stream and a localhost service worker.
- Run npm run test:quick and npm run test:quick-layout with -- chromium, -- firefox and -- webkit. Check import, print, offline reload and password recovery with fictional records on a real phone as well.
- On your HTTPS site, test Android Brave and Chrome, iOS Safari and desktop permission dialogs. Test denial and recovery, rear camera focus, rotation, backgrounding and resuming, poor light, holding one code steady, switching codes, duplicate handling and removing a device. Confirm camera indicators turn off after leaving. Verify Test camera and the design preview make no real entries.
- Verify the device time zone, midnight rollover, exported seconds, filters, backup and restoration before use. Test from each installed app and profile that will hold records. Export before changing the site address, reinstalling, clearing storage or changing devices.

## Advanced builder

Local release candidate. Complete the live checks with fictional records before using student data. The full package includes Local-test-results.txt.

## Motion and export comparisons

Build first. Repeat with chromium, firefox and webkit using the bundled Playwright tests.

- Run `npm run test:sweep -- chromium`. The test seeks each real browser animation to 4%, 33%, 68% and 92% and compares computed properties on representative targets. It checks distinct sequences, visible bounds, multiple states and cancellation for 78 choices across 34 designs at 320, 768 and 1366 pixels. Set SHEET to a local path prefix to capture sample sheets.
- Run `npm run test:sweep -- chromium --timing` separately. Groups of six effects run to completion at each width with rotating designs. Median and 95th percentile frame callback intervals are in milliseconds. This is a scheduling sample on the test host. It cannot certify device refresh rates.
- Set ENGINE to the browser name and run `npm run test:replay` and `npm run test:parity`. The former checks all 78 individual selections on actual editor preview targets. The latter imports a project with 14 different screen designs, a linked palette, device rules and motion overrides. It compares the complete serialized appearance and sampled computed styles between the live editor and the shared tracker components using the exported CSS and settings with fictional data. It matches client widths after scrollbars and allows fractional height rounding for entry padding.
- In the gallery, check how the selected effect looks at normal speed. Repeat on actual phones and laptops before deployment. Static, reduced motion and camera performance restrictions intentionally limit playback. Changes to an inherited setting can be hidden by a screen override.

## Studio regression tests

After the build run npm run test:editor with ENGINE set to chromium, firefox or webkit. This exercises the actual offline builder, linking, motion controls, screen overrides, comparisons, sample states, sizing and generated configuration. Run npm run test:motion -- chromium and repeat with firefox and webkit. Each engine mounts a representative interface using the actual appearance hook and checks 34 styles × 12 presets × three widths, then 34 styles × light and dark × three widths with motion reduction. It exercises each animation separately. These checks verify activation, suppression and browser errors. They do not measure physical frame rates or certify visual quality.

For a real pilot try phone rotation, the on-screen keyboard, high contrast, screen reader and a slow camera while editing a palette with actual school colors. Check legibility on photos and gradients as well as custom foregrounds, decorative effects, printed QR cards and status colors. Test a private backup before replacing a live build.

## Functional and security coverage

| Area               | Automated local evidence                                                                                                                                       | Remaining live check                                                               |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Owner and staff    | Activation, Google token audience, email-bound invites, access removal, delegated roles, assignment scopes and transfer                                        | Use real Google users, sign-in popups and restricted staff devices                 |
| Student records    | Typed fields, enrollment rollover, privacy, ID replacement, QR expiry and class boundaries                                                                     | Validate a representative roster and retention obligations                         |
| Attendance         | Late thresholds, partial days, multiple visits, closure, custom credit and retry handling                                                                      | Test real schedules, printed passes, cameras and device clocks                     |
| Capacity           | Local SQLite with 1,200 students, 1,200 scans and 7,200 records across 15 pages. Local workerd with 32 simultaneous duplicate scans and a single accepted mark | Measure live latency, CPU and account-wide quotas. Run a supervised arrival period |
| Backups            | Passphrase and corruption rejection, v1 and v2 restore, transaction rollback, migration and cloud restore permission checks                                    | Rehearse the actual hosted rollback and encrypted restore with a realistic dataset |
| Public files       | Generated ZIP boundary checks, HTTP headers, preflight, file integrity, update checks and Wrangler dry run                                                     | Verify production responses, secrets and authorized domains                        |
| Availability       | Scheduled events in workerd, mocked provider replies, interval checks, failure redaction and alert cooldown                                                    | Confirm real token exchange, alerts and the next scheduled period                  |
| Browser and device | Network-disabled builder, QR image and CSV export, generated PWA cold start, synthetic camera, encrypted queue and reconnect                                   | Physical Android, iOS, school browsers and Windows install and removal             |
| Accessibility      | Automated rules tagged WCAG 2.0, 2.1 and 2.2 A or AA on six wizard steps and nine tracker areas. Layout width checks at 320, 390 and 1280 pixels               | Keyboard, screen reader, zoom, contrast, motion, theme and print review            |

## Local launch rehearsal

- A generated Worker runs in Miniflare with 1,200 fictional students and 24 staff clients. The test checks arrivals, departures, 240 device timestamps and 24 replay attempts. It restores a passphrase-protected backup into a second empty database and compares records. Use the counts in Local-test-results.txt to plan a live trial.
- The scan phase recorded 26,473 SQL row writes across 2,400 events. The wizard rounds the local ratio up to 12 writes per event. This is an estimate and cannot enforce account limits. A schedule with checkout counts a second scan for each session. Check other traffic separately. Staying within these estimates does not establish real-world capacity.
- Time advances across 191 simulated calendar days with mocked Google responses, a 30-day interval, no visits and no midnight triggers. Other tests exercise stale scheduler detection, revocation, webhook cooldown, monitor locking, mail quotas and recovery. A simulated first deployment tests the local consent callback and separate-account requirement with fictional Google responses. A simulated update checks release verification, monitor credentials and public files without publishing.
- Extended checks cover simulated phone rotation and touch interaction, keyboard focus, reduced motion and accessibility samples for 10 layouts in two color modes. Print checks render PDFs and match 20 QR cards to their original data at 150 dpi and count 140 attendance entries. Device profiles do not test real camera hardware or assistive technology.

## Design checks in 0.7.1

Run `npm run build` first. Run `npm run test:pages -- chromium` and repeat with `firefox` and `webkit`. Install each Playwright browser before testing. Set the environment variable `AUDIT_VIEWS=1` to add 102 rotating axe samples in Chromium. Set `SNAPSHOTS` to a private output directory for overview, scanner, students and sign-in screenshots. Set `ALL_SHOTS=1` as well to capture every screen.

The offline page suite renders each of 34 designs with simulated owner data at 320 × 710, 768 × 1024 and 1366 × 840. It covers the nine staff pages plus sign-in, offline scanner, loading, setup error and owner activation. All three engines together cover 4,284 views. Checks include selected design and page identity, motif presence and decoding, active navigation, overflow, scanner details and low-cost camera styling. The suite opens the CSV file picker by click and Enter on each device profile with Claymorphism. A separate test checks for distinct artwork and readable navigation while holding the brand color constant. Each test checks defined conditions. Visual judgment and physical testing with real school branding are still necessary.

The preset tests check all 680 style, layout and appearance combinations for each of three browser engines. Each combination renders the overview using a simulated owner. Screen widths and navigation modes rotate across cases. These are programmatic checks of geometry, selection, content and paint, with an accessibility sample in Chromium for each style. They do not exhaust every component combination or user-supplied palette.

The gallery tests exercise search, favorites, interactive comparison, phone and tablet widths, a generated two-color logo, a background, locks and undo, a saved theme, screen overrides and the reduced scanner effects. The tests open the selected tracker on a loopback server, load a packaged pixel font, check the sign-in view, open the offline scanner and verify recovery after the service configuration fails before the school file loads. The tests block external network calls in that session. Authentication and the camera still require a physical trial.

Before publishing, confirm that only approved public images and text appear on the sign-in page. Check the longest institution name, low vision and high contrast settings, keyboard focus, animation preferences, actual logo colors, printed QR codes, the busiest roster and offline scanning on the slowest supported device. Repeat in every language used by staff. The bundled decorative fonts use a Latin subset with system fallbacks for other scripts.

## Responsive checks in 0.7.1

The layout suite checks the six wizard steps, all nine owner pages, ten templates, long school names, portrait and landscape layouts, sign-in, offline unlock, project and QR dialogs, role comparison, report pagination and the deployment guide. Widths span 320 to 1,920 CSS pixels, including the break between the phone and tablet layouts. Chromium includes extra checks with forced colors and dark-theme accessibility samples. A programmatically resized browser is only an approximation of each physical device.

Before rollout, try the school's actual theme and longest names. On a phone, rotate while editing a field, open and dismiss the keyboard, page to the last navigation item, select a student and check the printed code. On a tablet, test split-screen multitasking, the scanner and dialogs. On a laptop, test a small window, 200% zoom, keyboard-only use, preferred contrast and a screen reader. Check the intended printers in A4 and Letter mode.

## Windows release rehearsal

On a clean disposable Windows x64 test account, inspect the unsigned installer according to school policy. With Node 24 installed, from the full release folder run **node windows/test-install.mjs --disposable-profile**. It refuses an existing installation and checks silent setup, reinstallation, uninstall, the shortcut, version registration, packaged files and preservation of a fictional project. It changes only the test profile. If it fails, inspect the disposable profile before retrying.

Separately, manually install 0.2 in a fresh test profile. Save a fictional project outside the installation directory. Install 0.3 in place, start from the menu, import the project, verify the roles and generate a ZIP offline. Remove the app using Windows Settings. Check the shortcut is gone, and that the saved file still opens in the standalone builder. An archive integrity check cannot validate the Windows runtime.

## Security review scope

The table maps release controls to areas of the [OWASP Application Security Verification Standard](https://owasp.org/www-project-application-security-verification-standard/). A complete independent assessment is still required before a compliance claim.

| Area                  | Controls                                                                                                                                            | Operational caveat                                                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity and sessions | Google provider, verified email, signed Firebase ID token, issuer, audience, expiration and recent authentication on privileged actions             | ID tokens remain usable until expiration. Remove tracker access promptly. Enforce account security with the provider.                                      |
| Authorization         | Server-side capability checks, organizational group assignments, protected owner, narrower delegation and access checks on sync                     | Previously viewed data cannot be recalled. Export permissions govern built-in downloads. Readable records can be copied.                                   |
| Input and outputs     | Parameterized SQL, constrained role and policy definitions, formula-safe CSV cells, image re-encoding, script and framing policies                  | Review external files and use trusted deployment bundles. Checksums identify accidental changes. They do not establish publisher authenticity.             |
| Data at rest          | Passphrase-based AES-GCM protection for local queues and backups. QR values use opaque random IDs. The service worker caches the public shell.      | Browser storage and printed codes require physical safeguards. Manage encryption keys, downloads, screenshots, free text and historical copies separately. |
| API and logging       | Origin checks, bearer verification, per-instance request throttling, atomic writes, replay receipts, activity history and secret-free alert content | Throttling resets with the instance. It does not protect provider quotas against all traffic. The audit log is stored in the same database.                |
| Operations            | Pinned application dependencies, deployment preflight, additive migration, provider recovery bookmarks and encrypted data exports                   | Check dependencies again before release. There is no automatic cross-provider failover, independent off-site copy or uptime guarantee.                     |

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

- The offline wizard is independent of cloud services. The deployed tracker needs connectivity to sign in, open sessions, manage records and synchronize. An offline scanner must be prepared while online and used within its local session window and 24-hour validity. Offline device timestamps require scrutiny.
- One Worker and one SQLite Durable Object serve a tracker. The live list prioritizes open sessions and shows 250 sessions. Reports fetch 500 rows per page. Tables display 100 at a time. Imports use batches of 100. Report aggregation, QR printing and encrypted backup creation use browser memory. Narrow very large date ranges or print in groups.
- Application counters measure SQL cursor activity and calls reaching this database. They include scheduled work and omit some rejected requests, other projects, service overhead, CPU, hosting storage and transfer. Reset is at UTC midnight for daily counters. Confirm free limits in provider consoles.
- The web restore stages uploads of at most 20 million JSON characters and commits atomically. Provider database, request, memory and CPU limits may be lower. Test the largest expected backup. The same named project, original owner UID and an empty student roster and session list are needed for v2 imports. Review any restored staff permissions before reopening.
- Recovery points use Cloudflare's rolling history. The tracker lists up to 28 days and invalidates its selectable points following sensitive access, privacy or credential changes. Provider history has a separate lifetime. An interrupted restore requires inspection before retrying. Keep encrypted copies independently.
- A consented token exchange verifies one account and OAuth client. It cannot establish that every human can sign in. Google may revoke the grant. The scheduler cannot report its own complete outage. Set up the supplied private Apps Script monitor and verify setup, outage and recovery email. It uses a separate schedule but remains dependent on Google services.
- No production provider credentials, real maintenance cycle, live capacity measurement, real Windows installation, physical QR run, independent security assessment or school pilot was available for this release.

## Pilot decision

Use fictional data first. Record tester, device, time, build, expected and observed totals, errors, provider readings and the person responsible for each follow-up. Keep identifying information and credentials out of the report. Run an arrival and departure window with real devices, including a disconnection. Reconcile the roster, dashboard, CSV and backup with a manual count. Check the usage dashboard and both provider consoles.

Stop if a record is missing, duplicated, visible to unauthorized staff or unrecoverable, if an alert fails or if planned volume threatens a free limit. Preserve queues, switch to a supervised paper roll, investigate and retest before reopening. Obtain the school's privacy and security approval before a limited student pilot. Resolve findings and repeat the checks before general release.

## Provider references

- [Google Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas)
- [Time-based triggers](https://developers.google.com/apps-script/reference/script/clock-trigger-builder)

- [Google OAuth client management](https://support.google.com/cloud/answer/15549257)
- [Google offline authorization](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Firebase authentication token validation](https://firebase.google.com/docs/auth/admin/verify-id-tokens)
- [Firebase Hosting live channels](https://firebase.google.com/docs/hosting/manage-hosting-resources)
- [Firebase Hosting free usage](https://firebase.google.com/docs/hosting/usage-quotas-pricing)
- [Cloudflare Worker limits](https://developers.cloudflare.com/workers/platform/limits/)
- [SQLite Durable Objects on the Workers Free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [Cloudflare cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
- [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

- [Cloudflare point-in-time recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
- [Cloudflare object lifecycle](https://developers.cloudflare.com/durable-objects/api/state/)
- [W3C accessibility criteria](https://www.w3.org/TR/WCAG22/)

## Android and shared publishing

- From the source folder run `node tests/android-assets.mjs` against the supplied preview or pass an APK path. The test reads the embedded HTML, compares its bytes and exercises it in Chromium with a simulated Android bridge. For native acceptance on a physical phone, turn on airplane mode before first launch. Deny camera access once and test image import. Enable the camera in Android settings and open Test camera. Scan a test card and close the dialog. Verify no attendance was logged and the camera indicator turns off.
- Import docs/participants.csv, save and print one QR card, then scan it. Keep it in view and check for duplicates. Background the app, rotate, reopen and confirm permission recovery. Save CSV and an encrypted backup via the Android document provider. Restart and restore into a new tracker. Compare the date, seconds, names and totals. Verify the app lock on return from the home screen.
- Run `npm run build:hub`, then `node tests/shared-setup.mjs`. This exercises the wizard locally with simulated Google and Wrangler, including authorization failure, callback handling, successful deployment and upgrade. It binds a temporary loopback callback on port 49217. Run `node operator/setup.mjs --check` in a fresh build for the actual Wrangler dry run.
- Use the live pilot checklist in hub/START-HERE.md with synthetic data. Confirm successful owner sign-in on the authorized domain and create a workspace. Invite a second verified account on another device. Record one online scan and one from a prepared offline session, reconnect in the same open session and check for exactly two rows. Verify reports after refresh, revoke that browser and confirm the next server request fails. Remove the staff account as well to block a new registration. Check the next scheduled run and make an independent backup before testing pause, resume and permanent deletion on the demo workspace.
