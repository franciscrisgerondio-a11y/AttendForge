# AttendForge 0.9.0 · Choose where attendance is saved

## One Android phone

Install AttendForge-0.9.0-Preview.apk from a trusted source. Choose Test camera and grant Camera access. Close the test. Choose Create tracker, then Start camera. Scan a QR and confirm the name or choose Record anonymously. Export CSV saves today's records. Records lets you choose a date range. People → Import CSV accepts a file with just a Name column, or map the exact value on an existing QR. For a new roster, generate codes in People.

You can do this offline. No Google account or hosted site is required. The APK uses a local WebView with Android camera permission and the embedded QR decoder. It does not request Internet permission. Keep Android System WebView current. If live capture is unavailable, choose QR image or type the code. The APK is a preview build with a temporary signing certificate. Keep an encrypted backup before uninstalling, replacing the app or clearing its data.

## Multiple phones, tablets or computers

The service operator follows the guide in AttendForge-0.9.0-Cloud.zip once. A Firebase Spark project, Google sign-in and Cloudflare Workers Free are required. Treat the operator folder as private. Open the resulting HTTPS address in the browser on each device. The hosted builder is where Publish & share works. Local-only files have no shared service address.

1. Create a tracker on that site. If you already created one offline, use Settings → Backup tracker and export a password-protected backup. Restore that file at the trusted site.
2. Open Settings → Publish & share, review the summary, optionally edit staff permissions and select Publish & share. When prompted, use the approved owner Google account.
3. On the new tracker open Team, invite a staff member and send their individual QR code privately. They can scan it with the phone camera and sign in with the invited email. The general tracker QR works for existing members.
4. Use the shared link for future attendance. Each online scan uses the shared database. The original local copy is independent. Updates on the shared site arrive on the next online load.
5. For intermittent connectivity, prepare an offline session online, choose a passphrase and switch to the offline scanner before recording. Reconnect and keep it unlocked until zero scans are pending. Sync before session closure or midnight for daily attendance.
6. Use Share & manage to review devices, pilot usage and maintenance. Revoke a registration to block that browser. Use Team to remove the account or transfer ownership. Save an independent backup before unpublishing or deleting.

## One computer

Open AttendForge.html directly, or use the optional unsigned Windows installer. Data belongs to this browser profile. Save a private backup before changing device, browser or address. Attendance-Quick-0.9.0.html opens a single tracker. AttendForge-0.9.0-Web.zip serves a local-only builder over HTTPS. Only the separate Cloud package enables synchronized attendance.

See README.md for the source build, hub/START-HERE.md for operator details and Local-test-results.txt for the verified scope.
