/// `PUT /v1/devices` body (v37.12.0) — a typed request, as every method taking more than two
/// values (A28).
class RegisterDeviceRequest {
  const RegisterDeviceRequest({
    required this.token,
    required this.platform,
    required this.locale,
    this.appVersion,
  });

  /// The Firebase Cloud Messaging registration token of this install.
  final String token;

  /// `android` | `ios`.
  final String platform;

  /// `ar` | `en` — the app's language; the server writes each push in it.
  final String locale;

  final String? appVersion;

  Map<String, dynamic> toJson() => {
        'token': token,
        'platform': platform,
        'locale': locale,
        if (appVersion != null) 'appVersion': appVersion,
      };
}
