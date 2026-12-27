import 'dart:async';
import 'dart:developer';
import 'dart:io' show Platform;

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

import 'package:app/core/cache/shared_prefs_service.dart';
import 'package:app/core/features/push/data/models/request/register_device_request.dart';
import 'package:app/core/features/push/domain/repositories/push_repository.dart';
import 'package:app/core/locale/locale_cubit/locale_cubit.dart';
import 'package:app/core/router/router.dart';
import 'package:app/core/router/router.gr.dart';
import 'package:app/core/widgets/common/masrafy_toast.dart';
import 'package:app/firebase_options.dart';

/// Push notifications (v37.12.0) — Firebase Cloud Messaging, project `masrafy-bcec1`.
///
/// One app-wide singleton. The life of a token:
/// 1. [init] in `main` — Firebase up, listeners on, a tap that cold-started the app parked.
/// 2. [onSignedIn] when the signed-in shell appears — asks the OS for permission (once; the OS
///    remembers the answer), takes this install's token and registers it with the server in
///    the app's language. Every app start re-registers, which is what keeps the server's row
///    alive and moves a shared phone to whoever signed in last.
/// 3. Sign-out sends [tokenForSignOut] with the logout request (the server deletes the row in
///    the same request that revokes the session), then [onSignedOut] deletes the token at
///    Firebase — nothing can reach this install for the signed-out account again.
///
/// What a push shows is written by the SERVER (the OS draws it while the app is closed). While
/// the app is open the OS draws nothing, so the app shows the push as a toast; a tap on either
/// opens what the push is about ([_open]).
///
/// Nothing here may stop the app: every Firebase call is guarded and only logged.
class PushNotificationService {
  PushNotificationService(this._repo, this._prefs, this._router, this._locale);

  final PushRepository _repo;
  final SharedPrefsService _prefs;
  final AppRouter _router;
  final LocaleCubit _locale;

  /// The Settings switch. Absent = on: a customer is asked by the OS, not twice.
  static const _kEnabled = 'masrafy.push.enabled';

  /// `data.type` the server sends (`PushType` in `backend/src/push/push-messages.ts`).
  static const _typeApplicationStatus = 'application_status';

  bool _ready = false;

  /// The token the server holds for this install, once registered.
  String? _token;

  /// A tap that arrived before the signed-in shell existed (cold start, or signed out).
  RemoteMessage? _pendingTap;

  final List<StreamSubscription<Object?>> _subscriptions = [];

  Future<void> init() async {
    if (_ready) return;
    try {
      await Firebase.initializeApp(
        options: DefaultFirebaseOptions.currentPlatform,
      );
      final messaging = FirebaseMessaging.instance;
      // iOS: no system banner while the app is open — the toast is the foreground banner on
      // both platforms (Android never draws one in the foreground).
      await messaging.setForegroundNotificationPresentationOptions(
        alert: false,
        badge: true,
        sound: true,
      );
      _subscriptions
        ..add(FirebaseMessaging.onMessage.listen(_onForeground))
        ..add(FirebaseMessaging.onMessageOpenedApp.listen(_onTap))
        ..add(messaging.onTokenRefresh.listen(_onTokenRefresh))
        // The server writes pushes in the language the install registered with.
        ..add(_locale.stream.listen((_) => _reRegister()));
      _pendingTap = await messaging.getInitialMessage();
      _ready = true;
    } catch (e, st) {
      log('PushNotificationService.init failed: $e\n$st');
    }
  }

  /// The customer's own choice (the Settings switch), not the OS permission.
  bool get isEnabled => _prefs.getString(_kEnabled) != 'false';

  /// True when pushes will actually arrive: switched on AND allowed by the OS.
  Future<bool> isActive() async {
    if (!_ready || !isEnabled) return false;
    try {
      final settings =
          await FirebaseMessaging.instance.getNotificationSettings();
      return _allowed(settings.authorizationStatus);
    } catch (e) {
      log('PushNotificationService.isActive failed: $e');
      return false;
    }
  }

  /// The signed-in shell appeared. Registers this install and opens a parked tap.
  Future<void> onSignedIn() async {
    final parked = _pendingTap;
    if (parked != null) {
      _pendingTap = null;
      _open(parked);
    }
    if (isEnabled) await _register(askPermission: true);
  }

  /// Sent with the logout request so the server forgets this install in the same call.
  String? get tokenForSignOut => _token;

  /// After the logout request left: kill the token at Firebase too.
  Future<void> onSignedOut() async {
    _token = null;
    _pendingTap = null;
    if (!_ready) return;
    try {
      await FirebaseMessaging.instance.deleteToken();
    } catch (e) {
      log('PushNotificationService.deleteToken failed: $e');
    }
  }

  /// The Settings switch. Returns false when the OS blocks notifications for the app — the
  /// switch stays off and the customer is told to allow them in the phone's settings.
  Future<bool> setEnabled(bool enable) async {
    if (!enable) {
      await _prefs.setString(_kEnabled, 'false');
      final token = _token;
      _token = null;
      if (token != null) await _repo.unregister(token);
      if (_ready) {
        try {
          await FirebaseMessaging.instance.deleteToken();
        } catch (e) {
          log('PushNotificationService.deleteToken failed: $e');
        }
      }
      return true;
    }
    final registered = await _register(askPermission: true);
    await _prefs.setString(_kEnabled, registered ? 'true' : 'false');
    return registered;
  }

  Future<bool> _register({required bool askPermission}) async {
    if (!_ready) return false;
    try {
      final messaging = FirebaseMessaging.instance;
      final settings = askPermission
          ? await messaging.requestPermission()
          : await messaging.getNotificationSettings();
      if (!_allowed(settings.authorizationStatus)) return false;

      // iOS hands Firebase the APNs token a moment after permission; `getToken` throws
      // until it has. No APNs token at all = the Apple push key is missing in Firebase.
      if (Platform.isIOS && await _apnsToken(messaging) == null) {
        log('PushNotificationService: no APNs token — is the APNs key uploaded to Firebase?');
        return false;
      }
      final token = await messaging.getToken();
      if (token == null) return false;

      final result = await _repo.register(
        RegisterDeviceRequest(
          token: token,
          platform: Platform.isIOS ? 'ios' : 'android',
          locale: _locale.state.languageCode,
        ),
      );
      return result.fold(
        (failure) {
          log('PushNotificationService.register failed: $failure');
          return false;
        },
        (_) {
          _token = token;
          return true;
        },
      );
    } catch (e, st) {
      log('PushNotificationService._register failed: $e\n$st');
      return false;
    }
  }

  Future<String?> _apnsToken(FirebaseMessaging messaging) async {
    for (var i = 0; i < 10; i++) {
      final apns = await messaging.getAPNSToken();
      if (apns != null) return apns;
      await Future<void>.delayed(const Duration(milliseconds: 500));
    }
    return null;
  }

  bool _allowed(AuthorizationStatus status) =>
      status == AuthorizationStatus.authorized ||
      status == AuthorizationStatus.provisional;

  /// Language changed, or Firebase rotated the token: tell the server again.
  void _reRegister() {
    if (_token == null || !isEnabled || !_signedIn) return;
    unawaited(_register(askPermission: false));
  }

  void _onTokenRefresh(String token) {
    if (!isEnabled || !_signedIn) return;
    unawaited(_register(askPermission: false));
  }

  void _onForeground(RemoteMessage message) {
    final notification = message.notification;
    final navigator = _router.navigatorKey.currentState;
    final context = navigator?.context;
    if (notification == null || context == null || !context.mounted) return;
    MasrafyToast.notification(
      context,
      title: notification.title ?? '',
      message: notification.body ?? '',
      overlay: navigator?.overlay,
      onTap: () => _open(message),
    );
  }

  void _onTap(RemoteMessage message) {
    if (_signedIn) {
      _open(message);
    } else {
      _pendingTap = message;
    }
  }

  /// Opens what the push is about. Only ever over the signed-in shell — a push never lands a
  /// signed-out phone on an account screen.
  void _open(RemoteMessage message) {
    if (!_signedIn) return;
    switch (message.data['type']) {
      case _typeApplicationStatus:
        unawaited(_router.push(const PreviousApplicationsRoute()));
      default:
        // `test` and anything newer than this build: opening the app is the whole action.
        break;
    }
  }

  /// The signed-in shell is on the stack. Read from the router, not a flag, so every way out
  /// of a session (logout, an expired refresh, a password change) counts.
  bool get _signedIn =>
      _router.stack.any((route) => route.name == MainShellRoute.name);
}
