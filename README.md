# AttendForge 4.4.10

Create a branded attendance tracker, scan QR passes or ID barcodes, and review attendance by session. Use Quick Attendance on one device or publish a shared tracker for a team.

[Open AttendForge](https://attendforge.attendforge-app.workers.dev/) · [Download the 4.4.10 Cloud ZIP](https://github.com/franciscrisgerondio-a11y/AttendForge/raw/main/AttendForge-4.4.10-Cloud.zip) · [Update instructions](INSTALL-4.4.10.md)

## Get started

| What you want to do | Where to start |
| --- | --- |
| Run a shared tracker | Open the hosted app, sign in with Google, create a tracker and invite staff. |
| Record scans on one device | Download [AttendForge.html](https://github.com/franciscrisgerondio-a11y/AttendForge/raw/main/AttendForge.html), open it in a desktop browser and choose **Create tracker**. [Quick Attendance](#quick-attendance) works without an account. |
| Update an existing Cloud service | Extract the Cloud ZIP into a fresh folder and follow [Updating an existing service](#updating-an-existing-service). |
| Host a new Cloud service | Follow the [operator guide](cloud-release/START-HERE.md). Use `Setup-Windows.cmd` on Windows or `node setup.mjs` on macOS or Linux. |

## What's new in 4.4.10

Health now retrieves Cloudflare SQL rows, duration and peak SQL storage from dedicated analytics datasets. Administrators can compare previous-day SQL totals for a matching tracker using existing history. Health distinguishes missing data from zero and suggests what to check. Existing Health secrets and tracker budgets remain in use.

Tracker usage now highlights remaining writes and local reset time. The visible summary refreshes separately from history. Eligible tabs can share a recent summary. Account analytics are optional and restricted to the configured platform administrator. Unsupported metrics stay unavailable. Existing thresholds, tracker addresses and setup choices are preserved.

Create a shared tracker by entering a name, choosing an optional starting look and selecting Use defaults & review. For more control, select Continue to preview your design, add groups and customize staff roles. Check the roster and address before selecting Publish tracker. Your draft stays in this tab until you publish. Invite staff after publication.

Health reuses recent estimates for one minute. Use Refresh for a newer reading or load history and forecast on demand. Shared tracker writes now carry saved totals across restarts. Recent read-only activity may be lost on restart. Older reservations remain in estimates until 00:00 UTC (8 AM Philippine time). Storage does not reset. Check provider dashboards for account usage.

Shared trackers now save each scan together with its retry record and audit history. Concurrent first pass claims can share a write. Repeat views still check permission. Sign out from the tracker header and look for “You’re signed out” before leaving a shared device. Sync pending scans before changing accounts or updating. Old records stay in place. Keep a verified backup before upgrading and use the updated Worker to read new activity.

Team attendance uses smaller updates and shared daily write reservations. Invite each officer as a Scanner for their assigned groups. Check Usage before a large import or second session. Keep blue pending scans on the original device until synchronized. Usage estimates include occasional accounting writes. The daily reset does not clear storage.

In Settings, use Backup and recovery to download, reopen and check a saved file. Review the target and counts before restoring. Sync every device first. Cancel during upload or wait for verification once the commit starts. A backup request alone does not prove that you have a usable file.

In Reports, review the current dates, time zone, filters and sync status. Choose Export report to preview every page. Select individual records for CSV, Excel or Print / PDF, or select totals for grouped CSV. Share report remains separate. In local Records, select the row count to preview your export.

Scanner feedback distinguishes saving, recorded, duplicate, rejected and pending scans. Hold a pass until you see a result. If interrupted, check pending changes and attendance before retrying. Pending scans need synchronization.

My trackers prioritizes Create tracker or Resume. Open More for sorting and display options. Inside a tracker, More groups additional pages permitted by your role. Owners can dismiss the first check-in checklist on this device. Shared trackers skip the session step when daily check-in is ready.

Cloud loads the tracking workspace without downloading deployment templates. Open Advanced builder online before an offline export. Review & export shows when the files are ready. Keep export-template.json with the site. Standalone files remain self-contained.

## Welcome screen and branding

Try the interactive QR pass on the welcome screen. Select **Watch AttendForge in action** to load the one-minute video in portrait or landscape. The video requires an internet connection.

The [Cloud release](cloud-release/) contains the exact files in the current ZIP. The standalone editor and Cloud package now build from the same 4.4.10 source. Run `npm ci` and `npm run build:hub` to generate `operator/site/self-host.zip` using the bundled guide and the two original videos in `media/`. Use the versioned Cloud ZIP for hosted updates.

## Changes in 4.3.0

After signing in, select your initials or picture to set a preferred name, local profile image, landscape, motion and compact view. Auto follows your device clock. The bell lists workspace alerts. Your settings, pinned trackers and recent choices stay in this browser for this account.

Pin trackers in **My trackers** to build a deck. Swipe a pass or use the arrows to switch, then tap to open. Without pins, up to five available trackers appear. Resume opens your last available tracker. Paused trackers remain in the library. Small logos appear on passes and library cards. Larger images (over 48 KiB encoded) use an illustrated emblem in the workspace to limit loading time.

## Changes in 4.2.2

- Move a QR code or barcode out of view and show it again for fresh feedback, including after rejection. Holding it steady prevents repeated submissions.
- In **Members**, open one member’s **QR** and select **Share QR**. If file sharing is unavailable, send the downloaded PNG privately. Hosted owners can also use **Share QR portal** to distribute one sign-in link to the group.
- Under **Reports → Report tools and layouts → My report layouts**, save a named view on this device. Applying it restores columns, year, session and status while keeping your current dates, group and search.

## Changes in 4.2.1

Hosted owners can share an individual attendance report from the device or download it as text. Google Calendar now opens a draft event for review. Neither action requires Gmail or Calendar API permission.

### Share personal QR codes

Upgrade directly from 4.1.0 using **Update-Windows.cmd**. Sync pending attendance and make an owner backup before updating. Extract into a new folder and select your existing operator folder when prompted. Keep both folders. The tracker address, roster, QR codes and QR email fields stay in place. The new portal starts disabled. Finish any email batches before upgrading. Bulk QR email delivery is retired. Previous batch records stay in the database and cannot be resumed through the new interface.

1. As the hosted tracker owner, open **Members**. Verify each **QR email** under Edit or import new members with Member ID, Member Name, Group and QR email. Email, E-mail and Email Address are recognized too. Each member must have their own matching Google account. Check addresses carefully because a wrong address could give a pass to someone else. Existing custom fields do not grant access.
2. Select **Share QR portal**, customize the greeting, then **Enable portal**. Use **Share link** on supported devices, **Copy link** or **Download poster** and share it with your group. The poster opens the portal. It does not contain attendance credentials.
3. Members open the link in their browser, sign in with Google and download their own PNG or print their card. Retrieval needs a connection. A saved pass works offline. Google sign-in remains required. The portal never requests Gmail access or sends email.
4. Reopen the panel or select **Refresh status** to see claims. A claim means the server released the current pass. It does not confirm printing or attendance. Missing, shared, archived, expired and blocked entries cannot retrieve passes. Fix addresses under Edit. A changed record may require another claim.
5. **Block** stops one member from retrieving a pass. **Disable portal** retires the link for everyone. Re-enabling creates a different link and requires a new poster. These controls cannot erase copies already viewed or saved. Use **Replace QR** on an individual card to invalidate its old code. Refresh the pass page to get its replacement. Sync offline scanners after changing credentials.

Portal links, blocks and claim history stay on the hosted tracker. Portable owner backups include addresses but exclude portal access settings and claim history. Verify access settings after recovery. For an emergency code rollback, use the Worker's **Deployments** history in Cloudflare and choose a known working deployment. This keeps the current database and does not undo data changes. Rolling back to 4.1.0 brings back its previous email interface. Disable any shared link before rolling back so it will not resume when you upgrade again.

### Also in 4.0.4

- **Light and dark modes** now follow the tracker across Studio previews, mobile menus, scanner screens and shared service controls. Switching modes in a preview leaves your saved tracker preference alone.
- **Attendance status** colors, selected controls, chart bars and alerts have improved contrast in dark mode.

### Also in 4.0.3

- **Attendance trends** show exact values on a 0–100% scale. Quick Attendance uses scan counts. On narrow screens, use the arrows to browse dates without scrolling inside the chart.
- **Search everything** keeps the heading and search field visible as you move through results. Press Ctrl+K or Cmd+K to open it, then use the arrow keys and Enter.

Recent 4.x updates also introduced one [Template library](#design-studio) with 120 templates, a centered view for a single QR card and a print grid for multiple cards.

## Scanning ID barcodes

Use **Auto** for a mix of QR passes and ID cards. Choose **Barcode** when scanning printed IDs, especially if another QR code is nearby. Choose **QR** to ignore linear barcodes. The same choice applies to live video and photo uploads wherever barcode scanning is allowed. Use **Test camera** on the home screen to check decoding without recording attendance.

Show one code at a time. After a successful, duplicate or unrecognized scan, move the code out of view and present the next one. The camera stays active.

If the barcode runs off an edge, follow the arrow to move the card inside the preview. If both ends are cut off, move the card farther away. Keep both ends visible with a little space. The guide needs enough visible stripes to detect a pattern. If there is no arrow, center the card and hold it steady in even light.

Live scanning tries a barcode first when it sees a strong stripe pattern. If that fails, it still checks for QR. Uploaded images keep QR priority. The guide runs locally and cannot supply missing digits.

## Optional groups and member IDs

Open **Members → Groups (optional) → Add group**. Repeat for more groups. The section becomes **Manage groups**. Shared owners manage names and the default. Editors can assign members within their permitted groups. If you customized the roster tab, open it under your chosen label.

Choose **Default group** or leave **No group** selected. This applies to new entries and CSV rows with a missing group. Existing assignments stay unchanged. To organize a previous import, choose **Assign groups**, select a destination, filter to **Only members without a group**, select members and confirm. Each member has one current group. Shared changes support 100 members at a time. Repeat for more members. Use **Edit** for one person. Sync devices before deleting a group.

Import the exact printed barcode value into the ID field, keeping leading zeros. Show the entire barcode with a little clear space at both ends. If the camera supports zoom, try **Zoom for small codes**. Move closer if narrow bars merge.

## Using the shared tracker tools

1. Try **Tour** or **Search everything** (Ctrl+K or Cmd+K). Search for a person, session, registration, backups or retention. Available actions follow your role. The language selector covers core workspace, tracker navigation, attendance labels and camera controls in English and Filipino. Other screens and error messages still use English.
2. Use **Members → Bulk actions** for up to 100 people at once. Check suggested duplicates manually. Archiving and restoring changes QR credentials. In **Settings → Recycle Bin**, restore archived people, finalized sessions or individual records. A hidden session must be restored before its records appear. Retention also applies to recycled history.
3. In **Settings**, add statuses with colors, symbols and scoring for future sessions. Choose an optional three-day or seven-day offline window. Leave the default for a one-day limit. Check **Sync Center** on each device and review delayed attendance in Settings before publishing results. Changes must be within the chosen window and meet session rules. A queued or review item is not a confirmed arrival.
4. In **Settings → Automatic backups**, the owner can keep five encrypted copies on a trusted device. The timer runs while the tracker is open, visible, online and recently authenticated. A stale sign-in requires signing in again. Download a password-protected copy separately. Restore requires an empty tracker with the same project ID, owner and compatible groups. Review family access after a restore. Keep your configured deployment folder. Backup files do not include hosting credentials, device permissions or pending offline changes.
5. **Settings → Public registration** creates a link. Invitees sign in with Google and submit their name and optional answers. The owner checks the applicant, assigns a new ID and approves enrollment. Approval grants student portal access. Close the form when finished. Pending applications expire after 30 days. In **Student & parent access**, verify each email before linking it. Share the portal link privately. Only linked active students appear. The portal displays up to 200 recent marks. The student or guardian can request an excuse for an absence. The owner reviews it in Settings.
6. **Scanner → Participant self check-in** lets the owner display a ten-minute code or refresh it every minute. Show one code per tracker. A replacement invalidates the previous one. Keep the display open for rotation. Participants scan it with their phone, sign in and either provide their personal QR or enter their linked student ID. A parent link alone cannot check in by ID. Location checking uses the display device as the center. It needs permission on both devices and is an advisory check. The service does not save the participant’s coordinates in the mark. Revoke the QR after use. Standard staff scanning still works without participant accounts.
7. **Sessions → Event with multiple checkpoints** opens separate sessions for two to ten stations. Choose the right session before scanning. Supervised kiosk mode uses a PIN to exit the view. A reload exits it. Use a restricted staff account and device controls. For a school ID, open Test camera in local attendance to see the encoded value. Enter it exactly in the roster ID column, keeping leading zeroes. Choose Scanner → Start camera and center one complete barcode in good light. QR and barcode detection run together, including offline. Supported linear formats include Code 128, Code 39, ITF, EAN-13, EAN-8, UPC-A and Codabar. Staff need Record manually permission for ID entry. The separate passphrase-protected scanner and participant self-service accept only personal passes. A USB reader remains optional. For NFC, use a compatible device with an NDEF text tag containing an issued AF1 pass. Treat the tag like the QR itself.
8. **Reports** includes saved filters and columns, daily summaries, attendance heatmaps, streaks, profiles and absence review. Use the date range and filters to limit results. Export CSV or Excel, use Print / PDF, or print a blank roster. To migrate historical records import people first, download the CSV template and keep each session in one file of up to 500 rows. Review active filters, session names and times before relying on results.
9. **Design Studio → Easy → Overview layers** lets you drag dashboard sections or use arrow buttons. Role permissions are preserved. In Animations & motion, use the timeline to select a track and copy compatible motion settings. Use screen overrides to copy screen styles. Compare tablet, phone and desktop previews before applying changes.
10. **Health** estimates daily usage and storage growth based on samples for this tracker. Storage projections need growth on different dates. These are estimates. They do not increase free quotas. Under **Settings → Retention**, zero keeps attendance history indefinitely. A positive value from 30 to 7300 enables permanent scheduled removal of older closed sessions and audit entries. Download a backup before changing it.

## Optional Google actions for the shared service

The core tracker uses Google sign-in. Only the optional Sheets integration requests additional Google account access. Enable Google Sheets API for that integration. Review Data Access in Google Auth Platform after upgrading all clients. Remove unused Gmail sending and Calendar event scopes if no other app in the project needs them. Check Branding and Verification Center separately.

- In Reports, choose **Google Sheets** and authorize the same Google account. Sync is explicit and one-way. It creates a private report on first use and replaces the Attendance tab of that report on subsequent syncs from this browser. Unlink before using a new file. This uses the drive.file scope.
- In Sessions, choose Google Calendar to open a prefilled event. Only the session title, date and applicable time and zone are included. Review it in Google Calendar before saving. Later changes do not sync.
- In Reports, hosted owners can choose Share report and select one active member. Check the filtered preview before choosing an app and recipient. The operating system controls which apps are available. Download report saves a plain text file if sharing is unsupported. Protect downloaded attendance records.

## Automatic shared offline work

Open the shared tracker while signed in on each trusted device. When the connection drops, keep working in the same tab. The Offline banner shows the number of pending changes. You can register students, import CSVs, open sessions, make roster changes and take attendance within your assigned permissions. QR scanning offline requires the offline permission. Keep that tab open or reopen the same tracker with the same account to sync. Resolve any rejected changes and check the report online before finalizing the session. Do not clear browser storage while changes are pending. Cached reports can be incomplete. Use a connection for access changes, ownership, publishing, backup, restore, deletion and final exports. The older passphrase scanner remains separate.

The shared web app stores user-scoped snapshots and pending changes in IndexedDB with a non-exportable device key. The key lives in the same browser. Anyone with access to an unlocked profile should be treated as trusted. Sign out to remove snapshots. Pending changes remain for the original account. Server access changes only reach disconnected clients on reconnect. By default delayed attendance requires an eligible open session and a device timestamp within 24 hours. By default new sessions must sync on their original local date. Owners can extend both windows under Settings and review delayed attendance. Resolve rejected items in order. Retry preserves the original checks. To keep an updated server record, discard the conflicting local change and reapply any needed edits. Closed browsers cannot sync in the background.

The shared update uses the existing Worker and Durable Object storage. No additional provider is required. Replays count toward normal usage and free plan limits. Local-only apps and standalone tracker exports remain separate. To exercise the offline scenarios run node tests/shared-offline.mjs chromium, node hub/test.mjs and PUBLIC10=1 UI9=1 ENGINE=chromium node hub/test.mjs. Firefox and WebKit are supported by the browser tests.

## Design Studio

Open **Brand & layout → Template library**. Search 120 templates across 15 collections, save favorites and choose **Preview** to see your branding. Use **Compare current** to view the draft alongside a template. Switching the preview between light and dark leaves the template’s default appearance intact.

Choose **Use template**, then adjust colors, typography, layout and animations in the live preview. Try an animated logo or a video banner. Check the phone and desktop layouts before applying the design. See [Branding and preview settings](#branding-and-preview-settings) for per-screen controls and backups.

Shared tracker owners can add groups from Members. Open Morning and Afternoon separately under Sessions. Each can have optional sign-in and sign-out hours. Keep local Quick Attendance for simple timestamp collection.

## Updating an existing service

For shared services running 1.0.0 through 4.4.9, use the [4.4.10 Cloud ZIP](AttendForge-4.4.10-Cloud.zip) or copy the clean [Cloud package](cloud-release/) to a fresh folder.

1. Sync pending scans on every device, verify attendance online and export a backup.
2. Keep your configured operator folder private and intact. Extract the ZIP into a **new folder**.
3. From the new folder, run **`Update-Windows.cmd`** on Windows or `node update.mjs` on macOS or Linux. Select the original folder containing `wrangler.json` and `site/config.js`. Verify the Worker and Firebase project before confirming.
4. Reopen your existing URL and check for **4.4.10** in **My trackers**. Test a scan and confirm it appears on a second device. Keep the updated folder for future upgrades.

See the [offline sync test](INSTALL-4.4.10.md) and [operator instructions](cloud-release/START-HERE.md) for verification and rollback.

Live notifications update shared rosters across accounts. Owners can use Share & manage → Brand & layout → QR cards to style existing codes and My trackers → Delete to remove their tracker. Confirm the name only after all devices have synchronized and you have saved a backup.

## Browser-first attendance

Download the [illustrated guide](AttendForge-4.4.10-Guide.html) and open it in a browser. Some screenshots show earlier controls. On the hosted site select Continue with Google, create a tracker and publish it. Participants need no login. Any verified Google account can publish when the operator selects PUBLIC. Private sites can restrict publication to an email list. My trackers shows separate Owned and Joined views, search, publishing capacity and an optional installation shortcut. Staff membership is always invitation-based. Developer settings contains the advanced builder and a clean self-host package.

The shared service uses Firebase Authentication on Spark and Cloudflare Workers Free with SQLite-backed Durable Objects. Every tracker has an isolated database. Use Share & manage for usage, maintenance, devices, pause and deletion. Changes between users are retrieved online. The signed-in shared app automatically retries pending work when reconnected. Test the site and its sign-in with two accounts before production. Public service capacity is limited. No automatic billing upgrade is configured.

The offline browser file, optional Windows installer and preview APK work independently. Their data stays in the local profile. Local attendance on the hosted site is also device-specific, including on a shared computer. Set a lock, back up regularly and sign out on shared devices. To move an offline project, save its encrypted backup and restore under Local attendance on your trusted site, then publish. The Android preview uses a temporary signing key. Export a backup before uninstalling or switching builds.

### Build from source

Install Node 24 and run npm ci. Run npm run build:hub for both the standalone builder and the prebuilt operator folder. See hub/START-HERE.md for deployment. Run npm test and npm run test:hub. After building, set UI9=1 and ENGINE=chromium, firefox or webkit and run node hub/test.mjs with the matching Playwright browser installed. Tests substitute local provider fixtures. Set CHROME to override the Chromium executable. Set PUBLIC10=1 to test public registration and UI9=1 to run the two-browser simulation. Set AF_GUIDE to an empty directory during the public Chromium UI run to capture guide screenshots. The supplied guide is prebuilt. Run node tests/shared-setup.mjs for simulated account setup with a loopback callback. The output operator/site/self-host.zip is the same clean public kit offered via Developer settings. Run `node web-release.mjs` to generate the optional Quick HTML and web app. This script still names its outputs `Attendance-Quick-2.3.5.html` and `AttendForge-2.3.5-Web.zip`. These are separate from the Cloud service update.
 
On Linux install a JDK, Android SDK platform 35, build-tools 35.0.0, zip and unzip. Set ANDROID_HOME. Run sh android/build.sh --preview for an ephemeral test signature. For updates use your own private keystore and set AF_KEYSTORE, AF_KEY_ALIAS and AF_PASSWORD securely. Run sh android/build.sh without --preview. Keep the keystore outside the source tree. The supplied preview uses a temporary test signer. It cannot be updated in place by a differently signed release.

## Quick Attendance

1. Open AttendForge.html. Choose **Create tracker** to go straight to Scan, or **Import participants** to begin with a CSV. No sign-in, organization, schedule or roster is required. The optional Quick HTML export opens a single tracker directly.
2. If you have a list, start with docs/participants.csv. A header called Name and one name per row are enough. Map an existing QR column explicitly to reuse printed codes. Use a stable ID column when updating a roster. Reimporting names alone creates new people. Review skipped rows before confirming. **People → All QR cards** prints or saves the codes. Keep them private.
3. Open **Scan → Start camera**. For an unfamiliar code, register a person or record anonymously. Anonymous entries retain a code for future matching. Avoid scanning codes containing confidential information. You can also load a QR image or type the code. Confirm the recorded time on screen. Dates and times use the device clock and selected time zone. The default rule prevents a second check-in on the same day.
4. **Export CSV** saves today's entries. **Records** exports the filtered history with seconds. **Settings** controls duplicates, events, paired entry and exit, late arrivals, extra columns, sounds and the design. Enable Action and Duration columns for paired visits. Give each event a distinct name when using Once per event.
5. Use **Settings → Backup tracker** regularly. Browser storage (IndexedDB) is the only local database, including on the Windows launcher. It belongs to that browser profile and app address. Clearing storage, moving the HTML or using private browsing can lose access. Recover copy can open the last local snapshot where available. Keep a separate password-protected backup. The optional application lock encrypts saved records. Save the password securely. It cannot be reset. Test restoration on a spare profile before deleting anything.

### Phone cameras and installation

Android file viewers may open HTML under content:// and block camera access or storage. Use a browser tab at an HTTPS address. On Cloudflare Pages Free, choose Direct Upload, upload only the web ZIP generated by `node web-release.mjs`, then open the new pages.dev address. Choose Test camera and grant camera access to both the browser and site. No scan is stored during this test. Use Install app or Add to Home Screen if available. After initial loading, test reopening offline. Keep a stable production address. Use a separate site for each exported web app.

The web ZIP publishes the blank builder. For a branded single tracker, select Settings → Download installable web app and upload its ZIP instead. Anyone with the URL can see the branding and settings. Each device keeps independent data. Never upload a backup, roster, private deployment bundle or the full source archive to static hosting.

### Sharing

For an independent self-hosted daily tracker in the standalone builder, choose Shared attendance and expand Developer settings. Specify an owner's Google address. Personal Gmail works. The shared project uses Firebase Spark authentication and Cloudflare Workers Free with SQLite-backed Durable Objects. Deploy from the generated package and follow START-HERE.html. It opens a daily roster automatically when participants exist. Only the owner can import a Quick backup into a new empty shared tracker after recent sign-in. Migration covers IDs, names, QR values and attendance timestamps with a limit of 1,000 people, 3,000 scans and the request size limit. Keep the original backup for event names, extra fields, contact information and notes. Test with sample records first.

### Advanced builder


Design your attendance tracker offline, try it with a sample roster and export a private deployment package. This release candidate targets Firebase Spark and Cloudflare Workers Free. The builder, preview and package generation work without a network. Publishing, Google sign-in, synchronization and cloud maintenance require internet access.

**Updating an earlier tracker?** The local Cloudflare runtime rejected the redirect setting used in scheduled checks in 0.2. This could prevent hosting and Google checks. Version 0.3 uses a supported setting and still rejects redirects. Back up the tracker, import your saved project, regenerate the package and follow **Updates and rollback** in the new START-HERE.html. Replacing only the builder leaves the old Worker running.

## Previewing motion effects

Each of the 78 effects has a separate animation sequence. In **Animations & motion**, choose a category and an effect. Use **Replay animation** to try that effect in isolation on the corresponding sample and live tracker screen. The sample demonstrates the full effect. Your live preview follows device preferences, performance settings and camera limits. **Test all interactions** cycles through enabled categories, including configured delays and repetitions. To try all 78 choices individually, open the offline gallery.

Screen copies now report the screens that actually changed. Entry screens use the preview frame for their spacing. The offline scanner, dialog sample and component preview use the tracker styling. Moving gradients use a clipped layer, and count-up, countdown, glow and scanning feedback have separate targets. A live camera keeps its view clear.

## Palette and motion settings

Open **Brand & layout** and try these changes using fictional records.

1. Under **Brand palette**, choose **Use brand pair** or **Add color**. Name swatches, drag to sort or use the arrow buttons. Choose HEX, RGB or HSL, then link a swatch to a component. **Both** sets a shared value. Light or Dark takes precedence within the same scope. Screen assignments take precedence over global ones. Opacity blends the swatch against the reference surface. Use the gradient stops to make a background. An explicit Page assignment takes priority.
2. **Generate or extract colors** proposes shades, harmonies or up to 12 distinct samples from the uploaded logo or banner. Append keeps current assignments. Replace keeps locked swatches and their links. The palette has no fixed number of colors. Memory, device storage and file limits still apply. Keep the primary brand field dark enough for white text in generated icons. Bright colors remain available in the palette.
3. **Animations & motion** offers 12 named presets including Static. Recommended picks a starting point for the design. Choose an individual effect and customize timing or triggers. Preset changes preserve manual selections. Reset a category to inherit again. **Replay animation** demonstrates the choice. **Test all interactions** cycles through enabled categories in the sample area. The live tracker can reduce these effects for accessibility or performance. Scanners use short feedback and avoid camera overlays. Screen motion stays subordinate to the global transitions switch.
4. Choose **Per-screen styles** to open a matching preview. Pick a design or override a single property, color or motion category. The copy action replaces the target screens' overrides. **Device adjustments** sets spacing, radius, type scale and reduced motion at phone, tablet and desktop widths. Use Undo to reverse a change.
5. **Automatic** follows edits. **Pinned** and **Interactive** keep the current preview while editing. Navigate the sample tracker or select another screen. **Before and after** compares the last edit. **Affected screens** lists the screens using changed settings, including conditional content, with up to three previews per batch. **Multi-device** compares three sizes. **Simulate** switches between fictional states. Component and Animation modes isolate supported examples. Use Preview and Edit design to open the controls on a phone.
6. Use **Ctrl K** or **Command K** to search settings. Star a setting for quicker access. Favorites and saved palettes belong to this browser profile. Export a palette, theme or project to keep a separate copy.

Older theme and project files can be opened directly. Save the updated file under a new name. An older builder may reject the new settings. Updating a live tracker requires a new deployment package. See **Updates and rollback** in START-HERE.html. No new cloud provider or plan is required.


## Branding and preview settings

Use sample records to check your tracker across screen sizes. Review the sign-in page and scanner separately, since the scanner reduces visual effects to keep the camera view clear.

1. Upload a logo to extract two colors when the image contains distinguishable hues. The primary color is adjusted for white text. Add a login banner and, optionally, a background. Use school-approved public artwork. Branding is visible to visitors, including before they sign in. Use a PNG, JPEG or WebP under 5 MB. Each processed image must be under 1.5 million characters.
2. Choose an institution preset or a style. Keep the layout and navigation independent or choose the suggested template for your institution. The recommendations use local color distance, institution and light or dark preferences.
3. Adjust buttons, borders, shape, spacing, shadows, forms, typography, icons, badges, cards, charts, motion and backgrounds. Explicit changes carry over to ordinary preset switches. **Design locks & overrides** protects specific choices during a shuffle or style reset. A direct edit is always possible. **Default** releases one override and its lock. The undo and redo history holds up to 40 design changes in the current editing session.
4. **Per-screen styles** can give the sign-in, startup, activation, error, offline scanner or any owner page a separate treatment. Screen styles inherit the project brand, light or dark setting and manual changes. A screen preview needs a role with permission for that screen. **White label** hides the optional AttendForge credit. Google authentication retains its own label. The gallery uses simulated sign-in controls.
5. **Design quality report** compares text on reference surfaces. Use the offered darker color if the primary color fails the export check. Review the final result with the actual artwork. Automatic quality can reduce effects on slow devices. Both scanner views use reduced effects. **Performance** removes the decorative background. **Balanced** limits transparency and depth. The tracker honors reduced motion. Liquid Glass uses CSS effects to approximate refraction.
6. **Save locally** retains the latest 12 named designs in this browser profile. Favorites and recent presets use the same local storage. **Save theme** exports a portable Theme.json containing design settings, branding and QR card presentation. It excludes account and role settings. Keep it private. **Save project** is the editable backup for the whole tracker. Choose a separate backup location before clearing browser storage.

The builder includes all styles and offline typefaces. A generated site's public files contain shared interface code and the selected styles, graphics and additional fonts. Only the private development source includes the gallery. Existing projects start on **Original** until edited. Keep a backup before updating. No database migration, paid service or additional scheduled task is needed for this design update.

### Interface and device behavior

The builder adapts its preview to the screen until you choose a device. On phones and tablets use the arrows beside navigation or swipe across the tabs. A selected page stays visible after rotation. Small screens show labeled records and actions together. The permission comparison keeps its first column visible. Press Escape to leave the expanded preview. The sign-in and offline screens use your theme.

Existing trackers need a regenerated package to receive UI fixes. Save a backup, import the school's private project and follow the update section in the generated START-HERE.html. Existing installation IDs and permissions stay in use.

## Advanced deployment instructions

1. Open **AttendForge.html** in an up-to-date desktop browser. The Windows installer and Android preview are distributed separately.
2. Select **Advanced builder**. Enter the main administrator’s Google email. Customize the organization, groups, schedule, scoring and student fields as needed.
3. Edit staff permissions before export. Compare roles and preview each role. Upload a logo and banner, choose a layout and design the cards. Use a fictional roster for the first installation.
4. Choose **Save project** to keep an editable copy. **Review & export → Generate tracker ZIP** produces your school's site, Worker, configuration, deployment assistant, source, import template and checksums. Keep this package private.
5. Extract the generated ZIP. Open **START-HERE.html**. Set up the two free services, run **Check-Windows.cmd** and then **Deploy-Windows.cmd**. On macOS or Linux run `node setup.mjs --check` and then `node setup.mjs` with Node 24. Publish only from a trusted machine and approved accounts.
6. The owner signs in and enters the one-use activation code. Verify the published release with **Verify-Windows.cmd** or **node setup.mjs --verify** and check **Health** after the first scheduled run.
7. Set up independent email alerts using **START-HERE.html**. Complete **docs/VERIFICATION.md** with fictional records before handling real student data.

### Try it now

In the owner preview, open **Members**, find S-120 and choose **QR → Save PNG**. Under **Scanner**, select **QR image** and open that PNG. Look at **Reports**, search for Sarah Choi, then export a CSV. The sample accepts scans until 23:59 in the configured time zone. Configuration changes can reset preview records. Preview students are excluded from exported installations.

### School operations

- **Enrollment.** Add students individually or import the generated CSV with exact group names. Use a unique, stable ID. The UI checks the file before sending batches of 100 rows. Already completed batches survive a subsequent failure. Check the roster before retrying an interrupted upload.
- **Access.** The owner can invite staff, edit live roles, change assignments, revoke membership and transfer ownership. A named parent role can delegate only permissions it holds. Institution-wide administration requires institution-wide scope. Selecting a department expands to its current groups. Revisit assignments after organizational changes. Custom fields have a separate read permission.
- **Invitations.** Send the private link to the intended staff member. Invitations bind to verified Google email and expire in 48 hours. Both parties must confirm an ownership transfer within the transfer window. Acceptance removes the previous owner. Transfer control of the cloud projects separately. Sensitive actions need a recent login.
- **Timetables.** Use distinct names for simultaneous classes in a group. Each recurring slot has its own weekdays and date window. Exclusions, yearly holidays and half days apply across groups. Allow at least 15 minutes of lead time. Sessions must fit one local calendar day. The scheduler runs at 15-minute intervals. Configure automatic closure with enough time for offline devices to sync. A scheduler interruption can miss a short session. Check the Sessions page.
- **Scoring.** Each session freezes the roster, year and scoring policy. Status credit uses the percentages you configure. For checkout sessions, time credit divides completed minutes by scheduled minutes and caps the result at 100%. A third formula uses the lower of time and status credit. Custom statuses override the time formula. Pending and excluded records have no weight. Closing marks pending records absent. A correction requires a reason.
- **Reports.** Filter by date, group, status, year, session or student. Choose a column preset or pick individual fields. Export the chosen records, student totals, group totals or session totals. Analytics include weekly rates, arrival hours, time on site and students below target. Use short date ranges during busy periods. A data change during pagination can require a new export.
- **Cards.** Print A4 or Letter sheets or save an individual QR image. Store cards securely. Check the identity of the person presenting each card. A photograph can be copied. Replacing or archiving a pass revokes the previous code. The expiry setting applies to newly issued codes.
- **Offline capture.** On a trusted device, open the published site while connected, select the open session and choose **Prepare offline session**. Keep the passphrase. Open the offline scanner and unlock it. Reconnect as the same member and verify zero pending scans before clearing storage or closing the session. Queued scans are encrypted and rechecked on the server. Staff must review rejected or late submissions. Limit one active scanner window per device.
- **New year.** Back up and close open sessions. In Settings, map original groups to their destinations, choose whom to archive and start the new year. Add new group names through an update before rollover. Keep historical group names and field names in the project.
- **Privacy.** Review the notice and retention period with the institution. De-identification removes the archived student's profile and replaces their identifiers in attendance. Review free-text notes, previous files and vendor retention separately. Optional retention deletes up to four expired closed sessions per day and ages out audit entries. Inspect backlogs after large changes.

### Availability, updates and recovery

The free deployment uses the persistent Firebase Hosting live channel, Firebase Google authentication and a Worker with one SQLite-backed Durable Object per school. No paid add-on or billing activation is included. Keep the provider accounts on free plans. Health shows local estimates and scheduled checks. Provider dashboards remain authoritative.

The maintenance option schedules hosting checks, daily discovery and a consented Google identity test every 14, 30 or 60 days. The dedicated Google account is denied tracker access. A private webhook can receive failure alerts. The owner has no recurring login job. Revoked consent, disabled accounts, service changes, exhausted quotas or a stopped scheduler can still need intervention.

The first eligible scheduled run catches up overdue checks. A failed Google check has a six-hour retry interval. Independent email alerts use a private Google Apps Script with a separate key limited to anonymous service status. Keep this script private. The monitor relies on Google and its own trigger. Monitor installation and live testing require authorized accounts.

Use **Projects → Updates & recovery** to view up to five exported drafts on this device. Import the last private project to upgrade from an earlier release. Keep the same IDs, cloud accounts and Worker. Live roles and ownership are stored in the database. Save an encrypted backup before upgrading. Follow **docs/START-HERE.html** for rollback and recovery. Browser data can be cleared or isolated by path or profile. Keep the editable file and backups separately.

## Build and test

Use Node.js 24 and npm. From a clean extraction run the following commands.

```sh
npm ci
npx playwright install chromium firefox webkit
npm run qa
npm audit
```

The QA script builds the offline file, runs the Node tests, exports a fictional tracker in Chromium, verifies its deployment files, runs a local Worker, records 2,400 scans across 24 clients, restores an encrypted backup in isolated storage and exercises the offline PWA. Set WRANGLER to the absolute path of a local Wrangler executable to include its offline deployment dry run. Set ENGINE to firefox or webkit for additional runs of `npm run test:browser`. AF_ZIP overrides the sample output path. CHROME can select a Chromium executable. Test data and test keys stay local.

For mobile, keyboard and theme checks set EXTENDED_UI=1. Also set PDF_CHECKS=1 with Python 3 and PyMuPDF installed to check report rows and decode QR cards from rendered PDFs. Use these settings with the Chromium PWA test and install the WebKit browser. The tests use synthetic identities and stub third-party responses. No email or live service is needed.

After the ordinary QA run, use **npm run test:ui -- chromium**, **npm run test:ui -- firefox** and **npm run test:ui -- webkit** to repeat the screen checks. They use the most recent sample ZIP, with the same AF_ZIP value if overridden. The tests inspect text and controls within each layout and exercise keyboard and paging behavior. The physical device and assistive technology checklist remains in docs/VERIFICATION.md.

The QA command also runs the gallery and design tests. Run **npm run test:designs** with ENGINE set to chromium, firefox or webkit to repeat the design workflow, including a tracker on localhost. Run **npm run test:skins -- chromium**, then repeat with firefox and webkit, for the combinations of 34 underlying design styles, ten layouts and two modes. These tests use the same sample ZIP. Navigation modes and viewport widths rotate across cases. Chromium adds an accessibility sample per preset.

The full release includes Windows launcher sources. From a Linux cross-build environment with MinGW-w64, windres and NSIS 3.11 installed, run `sh windows/build.sh` after the web build. The optional Tauri wrapper and its separate manual workflow are source-only alternatives. The included setup uses the native Windows launcher. Windows tooling is in the full release ZIP.

## Source guide

| Location                                                           | Purpose                                                                   |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| src/studio.jsx, src/studio.css                                     | Offline gallery, project styling, favorites, comparison and local library |
| src/themes.js, src/theme-engine.js, src/paint.js, src/ornaments.js | Catalog, palettes, validation, style resolution and selected effects      |
| src/appearance.js, src/appearance.css                              | Shared tracker rendering, accessibility preferences and scanner behavior  |
| src/builder.jsx, src/design.jsx                                    | Offline wizard, drafts, policy panels and identification card designer    |
| src/ui.jsx, src/model.js, src/policy.js                            | Components, roles, validation, scoring and permissions                    |
| src/preview.js, src/tracker.jsx, src/management.jsx                | Sample SQLite database, live screens, reports, rollover and recovery      |
| src/scanner.jsx, src/live.jsx                                      | Camera input, encrypted queues, Firebase login and service requests       |
| src/generate.js, build.mjs                                         | Tracker packaging, checksums, prebuilt assets and standalone builder      |
| cloud/engine.js, cloud/operations.js                               | Authorization, enrollment, sessions, migrations and backup transactions   |
| cloud/worker.js, cloud/maintenance.js                              | Authentication, storage, usage, recurring jobs and alerts                 |
| cloud/setup.mjs, cloud/sw.js                                       | Publishing, OAuth consent, update assistance and offline shell            |
| cloud/monitor.gs                                                   | Private external uptime checks and recovery mail                          |
| src/sync.js                                                        | Checkpointing and safe replay of offline scans                            |
| tests, docs                                                        | Verification and operator guidance                                        |

## Release verification

See [the local release workflow](automation/README.md) for reproducible builds, checks and upgrade rehearsals.
