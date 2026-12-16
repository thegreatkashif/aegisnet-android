# AegisNet Android · 0.2

A mobile command centre for reviewing defensive network alerts. Launch the app to explore a synthetic snapshot without an account, backend or network connection.

## Quick start

1. Open **Overview** to see high-severity unresolved incidents and the review queue.
2. Choose **Tools → Import EVE JSON** to review a local Suricata export. Confirm replacement after checking the import counts.
3. In **Incidents**, search by address, device name or signature. Filter by severity, resolution or pins and sort by priority, time or volume. Open a record to pin it, review alerts, add notes, resolve or reopen.
4. In **Devices**, name observed endpoints and follow related incidents. **Network map** shows up to ten busy addresses linked by shared alerts. These links do not establish physical topology or exploitability. The overview radar is decorative.
5. **Analytics** shows the last hour ending at the latest event, severity counts and protocols. **Report** copies an aggregate summary without notes, signatures or addresses. **History** records reviews for the current snapshot.

The app reads UTF-8 newline-delimited EVE JSON up to 8 MiB. The first 2,000 valid alerts are retained. Each needs a timestamp, source and destination IP, and signature. Alerts with identical endpoints and signature are grouped within five minutes of the newest alert in each group. The highest severity wins.

Replacing the snapshot clears previous reviews, aliases and pins. Data is stored in WebView local storage without additional application encryption. History is not a tamper-proof audit log. Use sanitized exports on a trusted device.

## Build

Use JDK 17, SDK platform 35 and Android build tools 35.0.0. Open the repository root in Android Studio or set ANDROID_HOME and run:

```sh
./gradlew assembleDebug lintDebug
```

Install app/build/outputs/apk/debug/app-debug.apk on Android 9 or newer with an updated Android System WebView. Debug builds are for development. No signing credentials are included. The wrapper pins Gradle 8.11.1 by SHA-256.

The Java activity serves bundled HTML, CSS and JavaScript from a fixed asset allowlist. A worker parses imports. The app requests Internet access for user-initiated HTTPS snapshots. It has no automatic polling, analytics SDK, arbitrary shell or firewall control.

## Optional read-only lab feed

Use Python 3.10+ on your own lab server with a trusted TLS certificate whose hostname matches the URL on the phone. Prepare a dedicated, sanitized EVE snapshot outside this repository. The helper serves the entire selected file, including any non-alert rows, to authenticated clients. Keep this service on a private network.

```sh
export AEGIS_CERT=/path/to/fullchain.pem
export AEGIS_KEY=/path/to/private-key.pem
export AEGIS_FILE=/path/to/sanitized-snapshot.ndjson
export AEGIS_BIND=127.0.0.1
export AEGIS_PORT=8443
read -rsp 'Random access token: ' AEGIS_TOKEN
export AEGIS_TOKEN
python3 server/feed.py
```

Use a random ASCII token of at least 32 characters from a password manager. Loopback is the default for local testing. To connect from a phone, bind to the lab server's private address and restrict access to trusted clients. Choose **Tools → Fetch HTTPS snapshot**, enter https://your-lab-host:8443/snapshot and the token. Only use your own trusted endpoint. The token is not saved by the app. Requests reject redirects and time out after 15 seconds. Stop the server with Ctrl+C and unset AEGIS_TOKEN.

This is snapshot review. Continuous telemetry, a synchronized digital twin, policy enforcement and rollback are outside this build.

## Verification

```sh
node --test tests/model.test.js
python3 tests/feed_test.py
npm install --no-save --package-lock=false playwright-core@1.56.1
npx playwright-core install chromium --only-shell
node tests/smoke.cjs
```

The HTTPS test creates a temporary certificate with OpenSSL and uses localhost port 18443. The browser suite uses synthetic data and a simulated feed. Test Android document selection, device navigation, TLS and rendering on the intended phone before field use.
