/// Per-flavor runtime configuration. Mirrors Angular env shape per
/// constitution Principle VIII.
///
/// Firebase configuration is NOT here — it's read from the platform files
/// `android/app/google-services.json` and `ios/Runner/GoogleService-Info.plist`
/// by `Firebase.initializeApp()` at launch.
abstract class BaseEnvironment {
  String get baseUrl;

  /// Base URL of the Angular web frontend. Defaults to [baseUrl];
  /// override per env if the frontend is hosted elsewhere.
  String get webBaseUrl => baseUrl;

  bool get isProduction;
  bool get onboardingEnabled;

  /// Master switch for the biometric app-lock gate. When false the lock is
  /// never shown (cold start or resume) — used to disable it in dev/test.
  bool get biometricEnabled;

  /// Google OAuth client IDs (Firebase project `masrafy-bcec1`, GCP
  /// `226719496589`), created by Firebase when Google sign-in was enabled under
  /// Authentication. Feed `GoogleSignInService`, which obtains an ID token
  /// whose `aud` MUST be in the backend `GOOGLE_OAUTH_CLIENT_IDS` allow-list
  /// (verified server-side by `google-auth-library`).
  ///
  /// The project has three clients:
  /// - [googleServerClientId] — **Web**. Android only returns an ID token when
  ///   `serverClientId` is a Web client, and (since it is passed to
  ///   `GoogleSignIn` on both platforms) it also becomes the token `aud` on iOS.
  /// - [googleIosClientId] — **iOS**, bundle `com.masrafy.app`. The plugin
  ///   reads it from `ios/Runner/Info.plist` (`GIDClientID` + the reversed ID
  ///   as a URL scheme), not from here — keep the three copies identical
  ///   (`GoogleService-Info.plist` `CLIENT_ID` is the fourth).
  /// - `226719496589-kersf1g167p94a7col49rh9r16pmfueb` — **Android**. Google
  ///   matches it by package name + signing SHA-1, so the app never names it.
  ///   A new signing key (a release keystore, Play App Signing) needs its
  ///   SHA-1 added to the Firebase Android app, or sign-in fails with
  ///   `ApiException: 10`. Put in `GIDClientID`, every iOS sign-in dies at
  ///   Google with `Error 400: invalid_request` ("Custom URI scheme is not
  ///   enabled for your Android client").
  String get googleServerClientId =>
      '226719496589-ccqgt9lq59glcbe8ud12uo7rmlqscevk.apps.googleusercontent.com';

  String get googleIosClientId =>
      '226719496589-e2nn2m607i3c2tcprm49g4q5un0fuk0f.apps.googleusercontent.com';
}
