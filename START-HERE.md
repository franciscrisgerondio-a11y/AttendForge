# AttendForge 1.0.0

## Run attendance in a browser

Open the website your organizer provides. Choose Continue with Google → Create tracker → Publish & share. The first verified publisher owns the tracker. To join another team, open your invitation and use the Google account named by the sender. Participants need only their QR code. No installation, Firebase configuration or console access is required for organizers using the site.

Open AttendForge-1.0.0-Guide.html for 50 illustrated steps. You can also open Guide from the website. The pictures use fictional data. Use your own website address and invitations.

## Set up the shared website once

If you are operating the website, extract AttendForge-1.0.0-Cloud.zip. Follow site/guide.html → Host a site and START-HERE.md in that folder. Use a dedicated Workers Free account and a Firebase Spark project with billing disabled. Enable the Google provider, run Setup-Windows.cmd or node setup.mjs with Node.js 24 and choose PUBLIC when asked who can publish. Add your workers.dev hostname in Firebase Authentication. Test sign-in, a fictional roster, the camera and a second account before distributing the HTTPS link. For a private site choose approved publisher emails instead.

The website uses one service with separate SQLite databases. Public signup is limited to three published trackers per creator and 16 across the site. A private site allows five per creator within the same total. Free quotas can interrupt service. Review the provider dashboards. Scheduled maintenance runs every 15 minutes. Optional Google monitoring requires separate consent and a dedicated account. No hosting account, permanent signing key or live website comes with this package.

## Use a separate deployment or one device

- Developer settings → Download self-host kit provides a clean copy of the prebuilt shared service. Advanced builder → Export → Generate tracker ZIP creates a private package for one independent tracker. Follow START-HERE.html inside it. Never upload that complete ZIP to public hosting.
- Local attendance is stored in the browser profile. It is separate from the shared database. Set a lock on shared devices. To transfer data, use an encrypted backup, restore it on your own trusted hosted site, then choose Settings → Publish & share. Use the shared link thereafter. For offline shared scans first prepare a session online. Reconnect with it unlocked before the session closes.
- AttendForge.html is the local builder. Attendance-Quick-1.0.0.html opens a single local tracker. AttendForge-1.0.0-Web.zip is a static local-only web app. None of these files activates a shared service.
- The Android preview has no Internet permission and uses a temporary signing key. Back up before replacing it. It cannot update a differently signed build. Native camera and file-picker behavior still require physical-device testing. The optional Windows installer is unsigned.

Read Local-test-results.txt and docs/VERIFICATION.md for verification details. README.md covers the source build.

