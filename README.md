# AttendForge 0.1.0

Offline attendance builder and deployable tracker. Pilot release for evaluation with fictional records.

## Start on Windows

1. Extract the complete ZIP. Double-click **AttendForge.html** in Edge or Chrome. No server or Node installation is needed to use the builder.
2. For an optional Windows launcher, run **Start-Windows.cmd**. **Install-Windows.cmd** copies the builder into your local application folder and creates a Start menu shortcut using the existing Edge installation. You can remove that shortcut and the local AttendForge folder to uninstall. Export projects before moving or uninstalling the app.
3. Enter the institution, tracker name, Google owner account and time zone. Select the class schedule and edit the group list.
4. Use **Roles & access** to rename presets, duplicate a role, start from scratch, or compare permissions. Assigned staff receive specific groups when invited. Select the role above the preview and check the available pages. **Open preview** expands the working tracker.
5. Use **Brand & layout** to upload a PNG, JPEG or WebP logo. Pick a template and adjust the generated brand color. Change the component choices and inspect the mobile view.
6. Choose whether to run maintenance. Review the configuration, then select **Generate tracker ZIP**. Extract the new ZIP and open **START-HERE.html** inside it for deployment. Keep both exported projects and tracker packages private.

**Save project** downloads a portable editable file. Drafts autosave to this browser profile through IndexedDB where available. Moving the HTML, clearing browser data or switching profiles can hide or erase drafts. Back up the project separately. The offline builder needs no account or internet connection. Its preview resets on configuration changes or reopening. All preview records are fictional and are left out of generated websites.

### Try a scan immediately

In the preview choose Owner → Students. Find S-120 and save the QR image from the QR dialog. Switch to Scanner, choose QR image, then open Reports to see the attendance record. Scan again to try duplicate detection. Try the same workflow with the Scanner staff role to see restricted access. The sample session accepts scans until 23:59 local institution time. Blank new sessions use the configured rules.

### What runs where

- The builder uses React, JavaScript, IndexedDB and a bundled WebAssembly SQLite simulation. The shared attendance engine runs inside a transaction both in preview and on the deployed server.
- Firebase Spark hosts the generated web app and supplies Google sign-in. A Cloudflare Worker on Workers Free verifies the Firebase ID token. A private SQLite-backed Durable Object handles authorization, role definitions, roster snapshots, attendance, ownership and audit events. Firestore is unused.
- The generator packages an independent frontend, backend, configuration, code, checks, scripts and deployment guide. It puts only public design settings in the hosting folder. Its private folder contains the owner email and editable project. Cloud secrets are added interactively at deployment.
- Eight attendance presets share the same group and session engine. Their defaults vary. Use a group per class, subject or event and unique session names. Start and finalize each session manually. A session freezes its roster, start time, cutoff, checkout setting and grace period. Time-out is an explicit scan. A closed session requires a recorded correction.
- Ten presentation presets share components. Roles can select dashboard widgets, a start page and permitted modules. Scope is institution-wide or an explicit group list. The owner retains exclusive role changes, assignment changes, backups and transfers. Staff invitations last 48 hours. A transfer needs acceptance within 48 hours and removes the former owner. Privileged actions require a Google login within five minutes. Sign out and back in if prompted.
- The deployed app can cache its shell on a trusted device. Prepare one scanner session at a time. Offline fingerprints and queued scans are encrypted locally with a passphrase. Sync while the session remains open. The app checks on reconnect while its offline scanner is unlocked and the staff account is signed in. Rejected records remain for review. Server time and device time are distinct. An offline device cannot learn about revocation until reconnection.
- The optional scheduler runs every 15 minutes. The default identity test uses a dedicated consented account every 30 days. It requests a Google token and checks the account subject using the Firebase Google provider's web client. The assistant checks the downloaded client ID against the ID you supply. Confirm both match Firebase. Maintenance identities are blocked from the API. Optional alerts use a user-supplied webhook. No owner's password is collected. Google can revoke tokens. Scheduling cannot guarantee perpetual availability.
- Only use Spark and Workers Free accounts without paid add-ons. Check both service dashboards. Provider quotas are shared across projects or services in some cases. The assistant does not change or enforce billing plans. The local scan estimate covers potential scan calls, not total database reads, writes, bandwidth or CPU.

## Testing and known boundaries

Use **docs/START-HERE.html** for the deployment walkthrough. Use **docs/VERIFICATION.md** for checks and known limits. This build has no certification of compliance or universal uptime guarantee. Use a pilot before handling student data.

## Build and test from source

Use Node.js 24 and npm. Dependencies are pinned. The build embeds the prebuilt production tracker and deployment resources in the offline HTML.

```sh
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:browser
npm run test:cloud
```

The browser test uses fictional data and creates smoke.zip. The cloud test opens that file and uses an isolated local Worker with simulated Google responses. Set CHROME to a local Chromium executable and AF_ZIP to an alternate disposable test ZIP path if desired. The cloud test creates no provider resources. Browser tests and source rebuilds require initial development dependencies. End users only need the included standalone HTML.

The full source ZIP includes an optional Tauri 2 wrapper and a Windows build workflow. On Windows install Rust stable MSVC, C++ build tools, WebView2 and Node 24, then run npm ci and npm run desktop. Internet is needed for build dependencies and the embedded WebView2 installer. Native installers require separate Windows testing and signing. The portable HTML and Windows scripts can be used without the Rust build. Generated projects include web sources for rebuilding the web package. Use the full AttendForge source distribution for native builds.

## Important directories

| Location | Purpose |
|---|---|
| src/builder.jsx | Wizard, projects and preview |
| src/ui.jsx | Permissions, widgets and shared inputs |
| src/model.js | Shared configuration, validation and summaries |
| src/preview.js | Fictional local SQLite simulation |
| src/tracker.jsx | Roster, sessions, reports, QR cards, staff and settings |
| src/live.jsx | Firebase web login and service requests |
| src/scanner.jsx | Camera, QR image, encrypted offline capture and backup helpers |
| src/generate.js | Source and deployment ZIP assembler |
| cloud/engine.js | Transactional authorization and attendance operations |
| cloud/worker.js | Token validation, CORS, SQLite and scheduler entry points |
| cloud/maintenance.js | Hosting, OAuth and alert checks |
| cloud/setup.mjs | Interactive publishing and OAuth consent |
| cloud/sw.js | Public shell caching |
| tests/ | Local test suites |
| src-tauri/ | Optional Windows desktop wrapper |

