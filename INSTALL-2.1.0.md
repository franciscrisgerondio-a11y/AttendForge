# AttendForge 2.1.0 shared tracker update

1. Sync every device, including any separate passphrase-protected scanner. Verify attendance online and export a backup.
2. Keep your current configured folder. Extract AttendForge-2.1.0-Cloud.zip to a different folder.
3. Run Update-Windows.cmd in the new folder, or node update.mjs on macOS or Linux. Select the original configured service. Verify the Worker and Firebase project before confirming.
4. Reopen the same website and verify 2.1.0. On each trusted device open the shared tracker while signed in. Keep using that same browser profile or installed web app. A tracker cannot be opened for the first time offline.
5. Test with a temporary participant and session. Turn off Wi-Fi and mobile data, register the participant and scan the new card. Verify the pending counter. Reconnect, wait until the pending banner clears and check the report on another device.
6. Review conflicts before closing sessions. Retry keeps the same operation IDs. Discard removes only the first local change. Correct any dependent changes if necessary.

No new Firebase project, scheduled job, provider, or paid service is required. Browser storage is device-local. Do not clear it with unsent changes. Free tier usage limits still apply. Automatic sync requires the shared web app to be open and signed in. Scans must meet the original date, cutoff and permission rules and sync within 24 hours while sessions remain open. Session creation must sync on its original day. Standalone local Windows and Android apps are separate.
