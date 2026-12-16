# AegisNet Android · 0.3

[Download the 0.3 development APK](dist/AegisNet-0.3-debug.apk) · [SHA-256](dist/SHA256SUMS)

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

The Java activity serves bundled HTML, CSS and JavaScript from a fixed asset allowlist. A worker parses imports. Android uses a native HTTPS client with certificate validation, a fixed route list and no redirects. The app has no analytics SDK, arbitrary shell or firewall control.

## Live monitoring

Use **Tools → Live monitoring** with a trusted HTTPS URL ending in `/live`. Enter your token and connect. The app polls every five seconds in the foreground. A version digest avoids retransmitting unchanged alerts. Updates wait while a dialog or search field is being edited. Network errors retain the last view and retry with backoff up to one minute. Authentication errors require reconnecting. Tap the status bar to inspect timestamps, unread bytes and invalid records. Log inactivity does not prove a sensor outage.

The backend reads complete lines each second, tracks file identity and position, and keeps the latest 2,000 distinct alert lines in SQLite. Rotation and truncation are handled on the next scan. Rapid rotation before ingestion can still lose records. Only selected alert fields are returned by the live route. Use one database per sensor and log source. The backend can run independently while Android is closed. There are no Android background notifications.

The monitor cache is separate from the offline snapshot. Reconnecting to the same endpoint retains reviews for matching events, aliases and pins. Replacing offline data or resetting clears the live cache. The token is held in memory during the connection. Disconnect restores offline data. Only connect to trusted servers.

In Devices, label trust zones and review observed connections. In an incident, **Response preview** checks severity and protected or unknown zones. **Record simulation** adds a local history item. This is a simulation, with no firewall changes. Observed links do not provide a complete digital twin, policy dependencies or verified attack paths.

## Private backend setup

Use Python 3.11+ with SQLite and a trusted TLS certificate matching your private hostname. Give the service account read access to the EVE file, its directory and the TLS material. Use a separate writable directory for SQLite. Keep credentials outside the checkout. Use a random 32–512 character ASCII token without spaces. For local testing:

```sh
export AEGIS_CERT=/path/to/fullchain.pem AEGIS_KEY=/path/to/key.pem
export AEGIS_FILE=/path/to/eve.json AEGIS_DB=/path/to/alerts.sqlite
export AEGIS_BIND=127.0.0.1 AEGIS_PORT=8443
read -rsp 'Access token: ' AEGIS_TOKEN
export AEGIS_TOKEN
python3 server/feed.py
```

Loopback is accessible only on the server itself. To reach it from a phone, bind to the lab server's private address, restrict access to trusted clients and use `https://your-lab-host:8443/live`. Stop with Ctrl+C and unset AEGIS_TOKEN. Never expose the development service publicly. The legacy `/snapshot` route returns the entire input file and is disabled by default. Enable AEGIS_SNAPSHOT=1 only for a dedicated sanitized export. Set AEGIS_SAMPLE=1 for synthetic feeds.

For a persistent Linux deployment, the optional [systemd unit](server/aegisnet.service) expects the server directory under /opt/aegisnet, a dedicated aegisnet user and group, and a root-only /etc/aegisnet/monitor.env with the variables above in KEY=value format. Use /var/lib/aegisnet/alerts.sqlite as AEGIS_DB. Install the unit under /etc/systemd/system after configuring file access and TLS. Run `systemctl daemon-reload` and `systemctl enable --now aegisnet` on that host.

## Verification

```sh
node --test tests/model.test.js
python3 tests/feed_test.py
python3 tests/monitor_test.py
npm install --no-save --package-lock=false playwright-core@1.56.1
npx playwright-core install chromium --only-shell
node tests/smoke.cjs
node tests/live.cjs
```

The HTTPS test creates a temporary certificate with OpenSSL and uses localhost port 18443. The smoke test uses a simulated feed. The live test starts a real temporary TLS server on loopback port 18446 with a test certificate pinned in Chromium. It deliberately removes the input file to verify outage recovery. ClientTest.java checks the native client with TEST_URL, AEGIS_TOKEN and a trusted test certificate. Test Android document selection, device navigation, TLS and rendering on the intended phone before field use.
