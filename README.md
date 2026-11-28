# leipziggiesst-expo
leipziggiesst mobile apps with [Expo](https://expo.dev)

## How to Run
1. download Expo Go App for [Android](https://play.google.com/store/apps/details?id=host.exp.exponent&referrer=www) or [iOS](https://itunes.apple.com/app/apple-store/id982107779)
2. clone repository
3. install dependencies `npm install`
4. start the bundler with `npm run start` and scan the QR-Code with your phone to open the app in Expo Go

## Update general to latest
`sudo npm install -g npm-check-updates`
`ncu -u`
`npm install`

## Install
`npx expo install`

## Update
`sudo npm install -g eas-cli`
`npx expo install expo-updates`
`npx eas update:configure`

## Update EAS
`sudo npm install -g eas-cli`
`npx expo install expo-updates`
`npx eas update:configure`
When initial run:
`npx eas build:configure`

## Optimize 
* `npm install -g sharp-cli`
* `npx expo-optimize`

## Pre-check
`npx expo-doctor`

## Build
* `npx eas build --platform android`
* `npx eas build --platform ios`
 
## Submit
* `npx eas submit --platform android --profile internal`
* `npx eas submit --platform ios --profile internal`

## Run/Debug
* install [Android Studio](https://developer.android.com/studio)
  * start and install SDKs
* install Java
  * [SDKman](https://sdkman.io/install/)
  * `sdk install java 23-tem` 
* Connect Android device [with USB debugging](https://developer.android.com/studio/run/device#developer-device-options)
* run
  * `export ANDROID_HOME=~/Android/Sdk`
  * `npx expo run:android`

## Broadcast-Benachrichtigungen – via Supabase (ohne Firebase/FCM)
Der Versand läuft komplett über Supabase, Firebase ist dafür nicht nötig:
1. Admin-Broadcast (Tab „Broadcast", ohne Haken „OS-Push") legt serverseitig eine Zeile in `public.notifications` an (Edge Function `admin`).
2. **App offen (WebView):** Supabase Realtime liefert die Benachrichtigung sofort an Badge + Seite `/notifications` (Frontend `useNotificationsRealtime`).
3. **App geschlossen/Hintergrund:** Die Webseite übergibt nach dem Login ihre Supabase-Session an die native App (postMessage-Event `supabaseSession`, Bridge `useSupabaseSessionBridge` im Frontend). `backgroundSync.ts` registriert einen Background-Fetch-Task (min. alle 15 Minuten, auch nach Neustart), der `public.notifications` per REST pollt (RLS greift, anon key + User-JWT, Refresh-Token-Flow bei abgelaufenem Token) und für neue Einträge eine **lokale** Benachrichtigung auslöst (`Notifications.scheduleNotificationAsync`, trigger: null). Lokale Notifications brauchen kein FCM. `expo-background-fetch`, `expo-task-manager`, `expo-secure-store` sind installiert, `expo-background-fetch` als Config-Plugin in `app.json` (setzt u. a. `RECEIVE_BOOT_COMPLETED`).
4. Debug: Im Admin-Tab „Broadcast" unter „Push-Token-Traces" sieht man u. a. `session_sent` (Session-Bridge OK) bzw. `token_error` (FCM-Pfad).
Trade-off ohne FCM: Im geschlossenen Zustand nicht sofort, sondern erst beim nächsten Background-Fetch (Android/Doze: typisch alle 15 Min., evtl. seltener).

## Optional: OS-Push via Expo/FCM (Push-Token)
Zusätzlich zum Supabase-Sync kann ein Broadcast mit „OS-Push"-Haken als echter Push versendet werden. Dafür ist Firebase/FCM nötig:

### google-services.json
* Android-Package der App: `webviewgold.leipziggiesst`, Firebase-Projekt: `webviewgold-884a3`
* Die Datei `google-services.json` liegt im Projektroot und verweist in `app.json` über `android.googleServicesFile: "./google-services.json"`. Sie ist **absichtlich committed** (EAS-Cloud-Builds brauchen sie im Repo; der API-Key darin landet sowieso in der shipped APK und ist über Package-Name + SHA-1 in Firebase eingeschränkt).
* `expo prebuild` (läuft bei `eas build` automatisch) kopiert die Datei nach `android/app/google-services.json` und trägt das Gradle-Plugin `com.google.gms.google-services` ein – das initialisiert die `FirebaseApp` im App-Prozess.
* Ohne diese Datei schlägt `Notifications.getExpoPushTokenAsync()` auf Android fehl mit `Default FirebaseApp is not initialized in this process webviewgold.leipziggiesst` (im Frontend im Admin-Tab „Broadcast" unter „Push-Token-Traces" als `token_error` sichtbar, siehe `frontend/src/components/notifications/store/notifications-store.ts`).
* Bei neuem Firebase-Projekt/Package: Firebase Console → Projekteinstellungen → Android-App `webviewgold.leipziggiesst` → `google-services.json` herunterladen und hier ins Projektroot legen.
* Lokal testen: `npx expo prebuild --platform android --no-install` muss `android/app/google-services.json` anlegen und `apply plugin: 'com.google.gms.google-services'` in `android/app/build.gradle` eintragen; danach `npx expo run:android` bzw. `npx eas build --platform android`.

### FCM-Credentials für die Expo Push API (ohne das: Ticket-Fehler `InvalidCredentials`)
Die Expo Push API (`exp.host/--/api/v2/push/send`) braucht für Android-Token (`ExponentPushToken[...]`) FCM-Credentials des Firebase-Projekts, zu dem der Token gehört – hier `webviewgold-884a3` (Package `webviewgold.leipziggiesst`, siehe `google-services.json`). Ohne hinterlegte Credentials antwortet die API pro Ticket mit `"Unable to retrieve the FCM server key ..."` / `details.error: "InvalidCredentials"` (im Admin-Tab „Broadcast" unter „Fehlerdetails" sichtbar).
1. Firebase Console → Projekt **`webviewgold-884a3`** → Projekteinstellungen → Dienstkonten → „Neuen privaten Schlüssel generieren" → JSON herunterladen. Das Dienstkonto braucht die Rolle **„Firebase Cloud Messaging API Admin"** (bzw. „Firebase Admin"). Achtung: `leipziggiesst-0bcb775de04b.json` in `~/Documents` gehört zum Projekt `leipziggiesst` (Play-Submit) und funktioniert hier NICHT.
2. `cd leipziggiesst-expo && npx expo login` (Account `leipziggiesstdevs`, Besitzer des EAS-Projekts aus `extra.eas.projectId`)
3. `npx eas credentials` → Android → App `webviewgold.leipziggiesst` → „Push Notifications" → **„Google Service Account Key JSON"** hochladen (FCM HTTP v1 API). Der Legacy-FCM-Server-Key funktioniert seit Juni 2024 nicht mehr.
4. Broadcast im Admin-Tab testen; Restfehler der Expo-API erscheinen dort unter „Fehlerdetails".
5. Upload service account json to https://expo.dev/accounts/leipziggiesstdevs/projects/Leipzig-Giesst/credentials/android/webviewgold.leipziggiesst

## Token for notification (EXPO_ACCESS_TOKEN)
* `npx expo login` (als Account `leipziggiesstdevs`, der das EAS-Projekt in `app.json` besitzt)
* Access Token im Expo-Dashboard erstellen (CLI-Befehl `expo token:generate` existiert ab SDK 57 nicht mehr):
  * https://expo.dev/accounts/leipziggiesstdevs/settings/access-tokens → „Add robot" (z. B. `supabase-push`), Rolle **Viewer** genügt für reinen Push-Versand (least privilege; falls die Push-API `UNAUTHORIZED` meldet, auf Runner erhöhen), Token einmal kopieren
* Als Supabase-Secret setzen (nie in die App/app.json):
  * `cd ../frontend && supabase secrets set EXPO_ACCESS_TOKEN=<token> && supabase functions deploy admin`
* Test: `curl -X POST https://exp.host/--/api/v2/push/send -H "Authorization: Bearer $EXPO_ACCESS_TOKEN" -H "Content-Type: application/json" -d '[{"to":"ExponentPushToken[DEIN_TOKEN]","title":"Test","body":"Hallo"}]'`
