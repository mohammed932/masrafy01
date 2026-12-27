# Push notifications

How Masrafy sends push notifications to customers: how to set it up on your machine, how to add a new push, how to test it, and what to check when a push doesn't arrive.

Push uses **Firebase Cloud Messaging (FCM)** in the Firebase project **`masrafy-bcec1`**. It shipped in v37.12.0; the full change notes are in [CHANGELOG.md](CHANGELOG.md).

---

## 1. What the customer gets

Every push today comes from something an admin does on the dashboard:

| Admin action | Push the customer gets | `data.type` | Tap opens |
|---|---|---|---|
| Applications → lead status → **In progress / Done / Cancelled** | "Your application is being reviewed" / "…is complete" / "…was cancelled" | `application_status` | Applications screen |
| Support → **Resolve** a request | "Your support request is resolved" | `support_resolved` | The app |
| Business leads → status → **Contacted / Closed** | "Our team is following up…" / closed text | `business_lead_status` | The app |
| Customers → **Reactivate** an account | "Your account is active again" | `account_reactivated` | The app |
| Customer drawer → **Send test notification** (super_admin / sales_manager) | Test text | `test` | The app |

Moving a status back to Pending / New and deactivating an account send **nothing**.

The text is in Arabic or English, picked by the language the phone registered with. All text lives in `backend/src/push/push-messages.ts`.

---

## 2. How it works

```
App signs in ─► asks OS permission ─► gets FCM token ─► PUT /api/v1/devices  ──► customer_device row
                                                                                     │
Admin action ─► service commits ─► PushService.notify…() ─► FcmClient ─► FCM ─► phone
                                    (fire-and-forget)         (HTTP v1)
App signs out ─► POST /api/v1/auth/logout { pushToken } ─► row deleted ─► app deletes token at FCM
```

- **One row per installed app** (`customer_device`, token unique). When someone else signs in on a shared phone, the row moves to them.
- **A push never fails the admin's request.** Business pushes are fire-and-forget and run after the database commit. Only the admin's test push waits, because its result is what the admin wants to see.
- **Dead tokens clean themselves up.** When FCM says a token is gone (`UNREGISTERED`, `SENDER_ID_MISMATCH`, 404, invalid registration token), that row is deleted during the send.
- **No key, no push.** Without a Firebase key the backend still registers devices but skips every send and logs `push_disabled`. A developer without the key loses nothing else.
- **Foreground vs background.** With the app open, the app shows the push as an in-app banner (`MasrafyToast.notification`). With the app in the background or closed, the phone draws it.

---

## 3. Where the code is

**Backend** (`backend/`)

| File | What it does |
|---|---|
| `src/infra/fcm/fcm.client.ts` | Calls the FCM HTTP v1 API via `google-auth-library` (no firebase-admin). Loads the key, sends, classifies the result as `sent` / `dead_token` / `failed`. |
| `src/push/push.service.ts` | Device list and every send. One `notify…()` method per push type. |
| `src/push/push-messages.ts` | `PushType` enum and all push text (ar + en). |
| `src/push/customer-device.repository.ts` | The `customer_device` table. |
| `src/push/mobile-devices.controller.ts` | `PUT /api/v1/devices`, `POST /api/v1/devices/unregister` (customer JWT). |
| `src/push/admin-push.controller.ts` | `POST /api/admin/customers/:id/test-push`. |
| `prisma/migrations/20261227090000_customer_devices/` | The table and the `CUSTOMER_TEST_PUSH_SENT` audit type. |

Callers: `applications/admin-applications.service.ts`, `support/support.service.ts`, `business-leads/business-leads.service.ts`, `customer-auth/admin-customer-accounts.service.ts`, and `customer-auth/customer-auth.service.ts` (logout removes the device).

**Admin** (`admin/`): the "Send test notification" button in `features/customers/customer-detail.drawer.ts`.

**App** (`masrafy-app/`)

| File | What it does |
|---|---|
| `lib/core/features/push/push_notification_service.dart` | Permission, token, register / unregister, foreground banner, what a tap opens (`_open`). |
| `lib/core/features/push/data/…`, `domain/…` | Datasource and repository for the two device endpoints. |
| `lib/firebase_options.dart` | Firebase settings per platform (hand-written; the flutterfire CLI doesn't work on our setup). |
| `lib/main.dart` | `PushNotificationService.init()` at start-up. |
| `features/shell/…/main_shell_page.dart` | `onSignedIn()` when the signed-in shell appears. |
| `features/auth/domain/usecases/auth_usecase.dart` | Sends `pushToken` with logout, then `onSignedOut()`. |
| Settings & Security page / cubit | The "Notifications" switch (`setEnabled`). |
| `android/app/google-services.json`, `ios/Runner/GoogleService-Info.plist` | Firebase config files. |
| `android/app/src/main/kotlin/com/masrafy/app/MainActivity.kt` | Creates the `masrafy_default` notification channel. |
| `android/app/src/main/AndroidManifest.xml` | `POST_NOTIFICATIONS`, default icon / colour / channel. |
| `android/app/src/main/res/drawable/ic_stat_masrafy.xml` | White status-bar icon. |
| `ios/Runner/Runner.entitlements`, `Info.plist` | `aps-environment`, background mode `remote-notification`. |

---

## 4. Set up on your machine

1. **Get the service-account key.** Ask the Firebase project owner for it, or, if you have access: Firebase console → `masrafy-bcec1` → Project settings → Service accounts → **Generate new private key**.
2. Save it as `backend/secrets/firebase-service-account.json`. The folder is gitignored, and so is any `*firebase-adminsdk*.json`.
3. In `backend/.env`:
   ```env
   FIREBASE_SERVICE_ACCOUNT_PATH=./secrets/firebase-service-account.json
   ```
4. Restart the backend. The boot log should say **`fcm_enabled`** with `projectId: masrafy-bcec1`. If it says `fcm_disabled`, the key wasn't found. If boot fails, the file is there but isn't a valid key.
5. Run `npx prisma migrate deploy` if your database doesn't have `customer_device` yet.

Nothing else is needed on the app side: the Firebase config files are committed.

> **Never commit the key or paste it into chat, tickets or Slack.** If it leaks, delete it in Google Cloud console → IAM → Service accounts → Keys, then generate a new one.

---

## 5. Production

Put the key in the environment as base64 on one line (easier than a file in a container):

```bash
base64 -i firebase-service-account.json | tr -d '\n'
```

```env
FIREBASE_SERVICE_ACCOUNT_BASE64=<the output>
```

If both variables are set, `FIREBASE_SERVICE_ACCOUNT_PATH` wins. After deploying, check the log for `fcm_enabled`.

---

## 6. Android notes

- **Package name:** `com.masrafy.app`. Firebase Android app id: `1:226719496589:android:c8f9539892f068250ca5c4`.
- **Android 13+** asks for notification permission. The app asks after sign-in, once; after that the phone remembers the answer.
- **Channel** `masrafy_default` (high importance) is created in `MainActivity`. The backend sends every push on it (`FCM_ANDROID_CHANNEL_ID` in `fcm.client.ts`). If you rename it, change both places.
- **Icon:** the status-bar icon must be white on transparent (`ic_stat_masrafy`). A coloured icon shows as a grey square.
- **Emulator:** use a system image **with Google Play** (e.g. "Google APIs" / "Google Play"). Images without Google Play services can't get an FCM token.
- **Re-download the config file** (only if apps or OAuth clients change):
  ```bash
  firebase apps:sdkconfig ANDROID 1:226719496589:android:c8f9539892f068250ca5c4 --project masrafy-bcec1
  ```

---

## 7. iOS setup

> **Status: iOS can't receive pushes yet.** The APNs key hasn't been uploaded to Firebase. Everything in the app is ready; only the two Apple-side steps below are missing.

- **Bundle id:** `com.masrafy.app`. Firebase iOS app id: `1:226719496589:ios:fcfbf04d82ad2aff0ca5c4`.

**One-time setup (needs the Apple Developer account):**

1. developer.apple.com → Certificates, Identifiers & Profiles → **Identifiers** → `com.masrafy.app` → turn on **Push Notifications** → Save.
2. **Keys** → **+** → name it, tick **Apple Push Notifications service (APNs)** → Continue → Register → **download the `.p8` file**. Apple lets you download it only once, so store it safely. Note the **Key ID** and your **Team ID**.
3. Firebase console → `masrafy-bcec1` → Project settings → **Cloud Messaging** → Apple app configuration → **APNs Authentication Key** → Upload the `.p8` with its Key ID and Team ID.
4. In Xcode, Runner target → Signing & Capabilities: check that **Push Notifications** and **Background Modes → Remote notifications** are there. `Runner.entitlements` already has them; Xcode needs the team's provisioning profile to include Push.

**Notes**

- `Runner.entitlements` says `aps-environment = development`. When you archive for TestFlight / App Store with a distribution profile, Xcode switches it to production. One `.p8` key works for both.
- **The iOS Simulator can't receive real pushes.** Test on a real iPhone.
- If the app logs `no APNs token — is the APNs key uploaded to Firebase?`, step 3 is missing, or the profile has no Push capability.

---

## 8. Add a new push

Example: "Your offer was approved".

**Backend**

1. `push-messages.ts`: add a `PushType` member (`OFFER_APPROVED = 'offer_approved'`) and its text, ar **and** en (`OFFER_APPROVED_PUSH: PushContent`). If the text depends on a status, use a `Record<status, PushContent>` like `APPLICATION_STATUS_PUSH`, and leave out statuses that should send nothing.
2. `push.service.ts`: add `notifyOfferApproved(customerId, offerId)` that calls `fireAndForget(customerId, content, { type: PushType.OFFER_APPROVED, offerId })`. `data` values must be **strings**. Add the action to the list in the class doc comment.
3. In the feature service, call it **after the transaction commits**, never inside it, and never `await` it. Inject `PushService`, and import `PushModule` in the feature's module.
4. Never put personal data (names, amounts, ID numbers) in the push text or `data`. The phone shows it on the lock screen.
5. Update the table in section 1 of this file.

**App** (only if the tap should open a specific screen)

6. `push_notification_service.dart` → `_open`: add a `case 'offer_approved':` that pushes the route. Unknown types fall through to "just open the app", so older app builds stay safe with new push types.

No new error codes are needed. Run the usual checks (`tsc`, `npm test`, `check:codes`, `flutter analyze`).

---

## 9. Test it

**Quickest: the admin button**

1. Sign in to the app as a customer and allow notifications.
2. Dashboard → Customers → open that customer → **Send test notification**.
3. The message tells you what happened:
   - "Test notification sent to N of N phones" → it worked;
   - "This customer has no phone with notifications on" → the app never registered (see section 10);
   - "Push notifications are not set up on the server yet" → the backend has no key;
   - "could not be delivered" → FCM refused every token (dead tokens are removed; open the app again).

**With curl** (admin access token in `$AT`):

```bash
curl -X POST http://localhost:3000/api/admin/customers/<customerId>/test-push \
  -H "authorization: Bearer $AT"
# → {"success":true,"data":{"enabled":true,"devices":1,"sent":1,"failed":0,"removed":0}}
```

**A real case**: change an application's lead status to In progress on the dashboard; the customer gets "Your application is being reviewed".

**Android emulator**

```bash
# Point the app at your backend
flutter run --dart-define=MASRAFY_API_BASE_URL=http://10.0.2.2:3000

# Background the app, then open the shade and take a screenshot
adb shell input keyevent KEYCODE_HOME
adb shell cmd statusbar expand-notifications
adb exec-out screencap -p > shade.png
```

**Look at the data**

```sql
-- Devices registered for a customer
select platform, locale, "appVersion", "lastSeenAt" from customer_device where "customerId" = '<id>';
```

Backend log lines (no tokens or text are ever logged):

| Line | Meaning |
|---|---|
| `fcm_enabled` / `fcm_disabled` | At boot: key found or not. |
| `push_sent` | A send ran: `type`, `devices`, `sent`, `failed`, `removed`. |
| `push_disabled` | The customer has devices but the backend has no key. |
| `push_send_error` | A business push threw. The admin request was not affected. |

---

## 10. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Test push says `enabled: false` | Backend has no key | Section 4 or 5; check for `fcm_enabled` in the log |
| `devices: 0` | App never registered: notifications denied, Settings switch off, not signed in, or emulator without Google Play | Allow notifications in phone settings; turn the switch on; sign in again |
| `sent: 0, failed: 1, removed: 1` | Token was dead (app reinstalled, signed out, data cleared) | Nothing to do; the row was deleted. Open the app again to re-register |
| Android: arrives but grey square icon | Status-bar icon isn't white-on-transparent | Use `ic_stat_masrafy` |
| Android: nothing in the shade, `sent: 1` | Notifications for Masrafy turned off in phone settings, or the channel was muted | Phone Settings → Apps → Masrafy → Notifications |
| iOS: never arrives | APNs key not uploaded, or Simulator | Section 7; test on a real iPhone |
| Push in the wrong language | Device registered with the other locale | Changing the app language re-registers automatically; or sign in again |
| App crashes on a foreground push with "Toastification is not initialized" | The toast was shown without an overlay (the navigator context sits above its own overlay) | `_onForeground` passes `navigator.overlay` to `MasrafyToast.notification`; keep it |
| Signed-out phone still listed in `customer_device` | Logout ran with an expired access token (logout never refreshes it, by design), so the server didn't see it | Harmless: the app deleted its token at FCM, and the next send removes the row |

---

## 11. Firebase project facts

- **Project:** `masrafy-bcec1` (project number `226719496589`). Console: https://console.firebase.google.com/project/masrafy-bcec1
- **Apps:** Android `com.masrafy.app`, iOS `com.masrafy.app`. Two older apps for `com.masrafy01.app` are still in the project; they are unused and can be deleted in the console.
- **Plugin versions are pinned:** `firebase_core: ^4.0.0`, `firebase_messaging: ^16.0.0`. Newer ones (5.x / 17.x) bring Firebase iOS SDK 13, which conflicts with `google_sign_in_ios` over AppCheck under Swift Package Manager, and the iOS build fails. Upgrade them together with `google_sign_in`, and build iOS before merging.

### Google sign-in uses the same project

Google sign-in also runs on `masrafy-bcec1`. Its clients were created by enabling Google under Firebase → Authentication → Sign-in method.

| Client | ID (prefix `226719496589-`) | Used in |
|---|---|---|
| Web | `ccqgt9lq59glcbe8ud12uo7rmlqscevk` | App `googleServerClientId` (the token audience); backend `GOOGLE_OAUTH_CLIENT_IDS` |
| Android | `kersf1g167p94a7col49rh9r16pmfueb` | Matched by Google using package name + SHA-1; the app never names it |
| iOS | `e2nn2m607i3c2tcprm49g4q5un0fuk0f` | App `googleIosClientId`, `Info.plist` `GIDClientID` + reversed URL scheme |

**Every new signing key needs its SHA-1 in Firebase**, or Google sign-in fails on Android with `ApiException: 10`. This applies to a teammate's debug keystore, a release keystore, and Play App Signing. Push does not depend on the SHA-1.

```bash
# Get the SHA-1 of the debug keystore
keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android | grep SHA1

# Add it (remove the colons), then re-download google-services.json
firebase apps:android:sha:create 1:226719496589:android:c8f9539892f068250ca5c4 <SHA1> --project masrafy-bcec1
```

Production `GOOGLE_OAUTH_CLIENT_IDS` = the three IDs above, comma-separated, each ending in `.apps.googleusercontent.com`.

---

## 12. Not built yet

- iOS delivery (needs the APNs key, section 7).
- No notification inbox or history in the app; a push that was missed is gone.
- No push to the team (e.g. on a new business lead).
- No marketing or broadcast pushes. Every push goes to one customer because of one admin action.
