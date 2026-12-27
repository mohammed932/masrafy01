// Firebase options for project `masrafy-bcec1` (push notifications, v37.12.0).
//
// Written by hand from `firebase apps:sdkconfig` — the shape `flutterfire configure` emits —
// because the global flutterfire CLI does not run on this machine's Dart. Apps:
//   Android `com.masrafy.app` → 1:226719496589:android:c8f9539892f068250ca5c4
//   iOS     `com.masrafy.app` → 1:226719496589:ios:fcfbf04d82ad2aff0ca5c4
// These are client identifiers, not secrets: they ship inside every build, and Firebase
// restricts each key to its app. The same values live in android/app/google-services.json and
// ios/Runner/GoogleService-Info.plist — change all three together.

import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart'
    show TargetPlatform, defaultTargetPlatform, kIsWeb;

class DefaultFirebaseOptions {
  DefaultFirebaseOptions._();

  static FirebaseOptions get currentPlatform {
    if (kIsWeb) {
      throw UnsupportedError(
          'Firebase is configured for Android and iOS only.');
    }
    return switch (defaultTargetPlatform) {
      TargetPlatform.android => android,
      TargetPlatform.iOS => ios,
      _ => throw UnsupportedError(
          'Firebase is configured for Android and iOS only.',
        ),
    };
  }

  static const FirebaseOptions android = FirebaseOptions(
    apiKey: 'AIzaSyDs4aoChBhFQqfPVMD6HEJICLGKmzV3cD0',
    appId: '1:226719496589:android:c8f9539892f068250ca5c4',
    messagingSenderId: '226719496589',
    projectId: 'masrafy-bcec1',
    storageBucket: 'masrafy-bcec1.firebasestorage.app',
  );

  static const FirebaseOptions ios = FirebaseOptions(
    apiKey: 'AIzaSyAMIzk8lNh0dMmr0CIHw8_tbU77N_dfmng',
    appId: '1:226719496589:ios:fcfbf04d82ad2aff0ca5c4',
    messagingSenderId: '226719496589',
    projectId: 'masrafy-bcec1',
    storageBucket: 'masrafy-bcec1.firebasestorage.app',
    iosBundleId: 'com.masrafy.app',
  );
}
