# AegisNet Android

An offline command centre for reviewing Suricata alerts on Android. Start with the synthetic demo or tap **Demo → Choose file** to import a local EVE JSON snapshot. No server, Internet permission, analytics or firewall access.

## Review a snapshot

- The overview counts unresolved high-severity incidents. The radar is decorative.
- Search incidents by address or signature, filter by priority, inspect timestamps and ports, add notes, resolve or reopen.
- Devices lists addresses appearing in alerts. Select an address to inspect related incidents.
- History records reviews on this device. It is editable local state, unsuitable as a tamper-proof audit log.

Supply UTF-8 newline-delimited JSON, at most 8 MiB. Each alert needs a timestamp, source and destination IP, and signature. The first 2,000 valid alerts are retained. Incidents group identical source, destination and signature within five minutes of the newest event in each group. The highest severity wins. Addresses are observations, not verified device identities.

Review data stays in app-local WebView storage without additional application encryption. Replacing the snapshot or resetting to demo clears prior reviews. Use sanitized data on a trusted device. Never commit captures, secrets or signing keys.

## Build

Open this directory in Android Studio with Android SDK 35, JDK 17 and Gradle 8.11.1, or run `gradle :app:assembleDebug` with those tools. Install on Android 9+ with an updated Android System WebView. The Java activity serves local HTML, CSS and JavaScript from a fixed asset allowlist. A web worker processes imports.

## Tests

Run `node --test tests/model.test.js` on Node 22+. For the Chromium interface smoke test install playwright-core 1.56.1 in a temporary Node environment, install Chromium with its CLI and run `node tests/smoke.cjs` from this directory with playwright-core on NODE_PATH.

This version reviews snapshots only. Live ingestion, synchronized topology, policy evaluation, approved response and rollback need separate backend integration and lab validation.
