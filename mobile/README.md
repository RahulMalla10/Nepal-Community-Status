# Mobile app

The iOS and Android app is a separate Expo Router project. It uses the existing
FastAPI API and database; the web application remains unchanged.

## Run locally

Use Node.js 22.13.0 or newer. If nvm is not installed, `npm exec` can run the
project's pinned Node version without a global Node installation:

```sh
cd mobile
npm exec --yes --package=node@22.13.0 -- npm install
cp .env.example .env.local
npm exec --yes --package=node@22.13.0 -- npx expo run:ios --device 746C66B7-C470-454B-B080-2FE01E74B426
```

Set `EXPO_PUBLIC_API_URL` in `.env.local` to the API's `/api/v1` URL. The
default value works with an iOS simulator when the API runs on the same
computer. For an Android emulator use `http://10.0.2.2:8000/api/v1`; for a
physical iPhone, use the computer's LAN address, run the backend bound to
`0.0.0.0`, and build/install with Xcode signing configured. See
`../.local/command.md` for simulator, Android SDK, and device setup. This
variable is public app configuration, not a place for secrets.
For another iOS simulator, use only its UUID from `xcrun simctl list devices
available`, not the complete display label from `xcrun xctrace list devices`.
You can omit `--device <UDID>` to use Expo's interactive simulator picker.

MapLibre is a native dependency, so Expo Go is not supported. Use
`npx expo run:ios` or `npx expo run:android` to create a development build.

The native app includes the community overview, map/list Explore, report
details, incident reporting with library and camera media, sign-up/sign-in,
email verification, account deletion, report history, and the admin dashboard,
report review, and audit log. It also provides the confirmed Nepal Police SOS
dialer handoff. Session tokens use iOS Keychain or Android Keystore through
Expo SecureStore. The browser preview deliberately disables sign-in and native
reporting because it cannot provide the same secure storage and upload identity.
Signing out removes the token from this device. The backend issues stateless
tokens, so a token remains valid until its configured expiration.

## API discovery notes

| Website capability | Existing API | Native status / finding |
| --- | --- | --- |
| Public overview | `GET /incidents/summary` | Used by Home; counts and recent reports come from the API |
| Explore and detail | `GET /incidents`, `GET /incidents/{id}` | Native MapLibre map/list, district/ward search, status markers, details, status history, and media viewing |
| Create report and attach media | `POST /incidents`, `POST /incidents/{id}/media` | Native form, location pin/GPS, media validation, sequential uploads, progress, cancellation, retry, and receipt; backend remains authoritative for quotas |
| Register and verify email | `POST /auth/register`, `/auth/token/verify-email`, `/auth/resend-verification` | Native account flow uses bearer tokens; web keeps its cookie session |
| Sign in and protected requests | `POST /auth/token`, `GET /auth/me`; user/admin endpoints | Tokens are held in SecureStore and sent as bearer authorization; backend checks permissions |
| Account and reports | `GET /auth/me/incidents`, `DELETE /auth/me` | Signed-in report history and confirmed password-based account deletion |
| Admin dashboard and moderation | `/admin/dashboard/stats`, `/admin/incidents`, `/admin/audit-logs`; incident status route | Admin-only dashboard, server-filtered reports, detail/evidence review, confirmed status changes, and audit history |
| SOS and camera | Native camera plus system `tel:` handoff | Camera capture supports preview/retake and 60-second video cap; SOS requires confirmation before opening the dialer for Nepal Police 100 |

Web anonymous reports continue to use the existing HttpOnly cookie. Native
anonymous reporting obtains a separate random token from
`POST /auth/anonymous-token`, stores it in SecureStore, and sends it in the
`X-Anonymous-Reporter-Token` header. The backend stores only a hash and
continues to enforce report ownership and quotas. Do not weaken the web cookie
session. Application identifiers, supported OS versions, languages, and
support/privacy URLs remain release decisions before EAS store builds.

The Android development build compiles and installs on the configured emulator.
The iOS development build compiles, installs, and launches on the iPhone 16 Pro
Max simulator. Physical-device camera, GPS, dialer, and upload flows still
require device verification before release.
