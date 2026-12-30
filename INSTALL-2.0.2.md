# Installing AttendForge 2.0.2

## Existing shared website

Sync devices and back up the trackers. Extract the new Cloud ZIP into a separate folder. Run Update-Windows.cmd from that folder. Select the current configured folder containing wrangler.json and site/config.js. Confirm the original Cloudflare account and exact Worker name. Open the original site and verify the version and a test scan. No new Firebase setup is needed for the standard upgrade.

## Shared installation on Windows or Android

Open the updated site directly in Edge or Chrome on Windows, or Chrome on Android. Leave Messenger first. Select Install app. When available select Install on this device. Otherwise use the browser's application menu. Check that the installed app opens the correct website. Sign in and prepare the scanner for offline work in that installed app.

## Offline installers

On Windows x64, use AttendForge-Setup-2.0.2.exe. It installs to the user's LocalAppData folder and adds a Start menu shortcut. It is unsigned. Verify the file and follow your organization's software rules. Keep your browser profile and sync or back up before uninstalling or reinstalling.

On Android 8 or newer, use AttendForge-2.0.2-Preview.apk. Keep the original app. Export an encrypted backup on the old device, install the separate preview, and use Restore backup in the new app. Test a new scan and CSV export and verify existing records before relying on this copy. The preview is a separate install and has its own storage. This build uses a temporary signing key.
