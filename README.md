# Day One

An iPhone-first daily running streak app. Run at least 1 mile a day; see your current and best streak, live GPS distance, speed, pace and duration, mile notifications, and a private run journal. Optionally connect WHOOP recovery and post a finished GPS run to Strava.

## Run the app

Requires Node 24+, a physical iPhone with Expo Go for foreground tracking, or an EAS development build for background tracking. On a Mac with Xcode, use the iOS simulator to inspect the interface, but use a physical phone for real GPS.

```sh
npm ci
npx expo start
```

Scan the QR code with Expo Go on your iPhone. The app works offline without accounts: runs are stored locally and OAuth connections are optional. Permissions are requested when a run starts. If background access is denied, keep the app visible and unlocked to keep measuring; a development/production build is required for background location support. Test with a real device and actual movement before trusting distances or mile alerts.

## Set up Strava / WHOOP

The companion service keeps developer secrets off the phone and exchanges OAuth authorization codes. It does **not** store runs or tokens; tokens are saved in iOS Keychain via Expo SecureStore and passed to the service for API calls. For production, deploy `server/index.mjs` behind HTTPS, with the service environment variables in `.env.example`. Do not place client secrets in `EXPO_PUBLIC_*` variables. Protect the service with rate limits and a trusted deployment endpoint before public release; the stateless proxy is intended for a personally deployed app.

1. Create a Strava developer application and a WHOOP developer application. Set their callback URLs to `https://YOUR-SERVICE/oauth/strava/callback` and `https://YOUR-SERVICE/oauth/whoop/callback`. Strava's authorization callback domain must match the service hostname. Ask for Strava `activity:write` and WHOOP `read:recovery offline` permissions.
2. Set `PUBLIC_URL`, `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET` on the HTTPS service; run `node server/index.mjs`. For local development set `PUBLIC_URL=http://localhost:8787` and use a tunnel for a real phone, updating `PUBLIC_URL` to the HTTPS tunnel address.
3. Set `EXPO_PUBLIC_API_URL=https://YOUR-SERVICE` in the app's environment, restart Expo, and make a build with the `dayone` URL scheme. A real iPhone build is needed to test provider redirects reliably; register the exact HTTPS callback URLs in each provider's developer console.
4. Connect accounts in the Connect tab. When a GPS run is finished, open the Journal and tap **Post this run to Strava**. A successful upload may take time to process on Strava. WHOOP displays your latest recovery score if available.

To build for iPhone, run `npx eas-cli@latest build --platform ios` after configuring an Expo account and Apple signing credentials. Do not commit `.env` or developer secrets.

## Rules and privacy

A day counts once if a saved run **starts** on that local calendar day and covers at least 1 mile (1,609.344 m). A short run stays in the journal without advancing the streak. A streak is current if today or yesterday has a qualifying run. Historical best is consecutive qualifying local days. Tracking ignores inaccurate fixes (>35 m), jitter (<4 m), out-of-order fixes, and unrealistic jumps (>12 m/s). Pause stops recording; the final run is saved only when **Finish & Save Run** is pressed. Distance, speed, and pace are GPS estimates; the app is not a safety device. No location points are uploaded to WHOOP; Strava receives a GPX file only when you explicitly tap Post. Deleting the app removes locally stored runs; there is no cloud backup or import in this version.

## Checks

`npm run typecheck` validates TypeScript. `npm test` checks streaks, distance filtering, GPX encoding, and OAuth callback security. `npx @expo/agent-cli lint` checks Expo conventions. The API can be started locally with `PUBLIC_URL=http://localhost:8787 node server/index.mjs`.
