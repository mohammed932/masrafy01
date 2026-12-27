/// Wire payload for `POST /api/v1/auth/logout`. The backend revokes the
/// passed refresh token; clients without one (best-effort logout) still
/// hit the endpoint with `null` so the audit event fires.
///
/// [pushToken] (v37.12.0): this install's push token — the server stops
/// pushing to it in the same request that ends the session.
class LogoutRequest {
  const LogoutRequest({this.refreshToken, this.pushToken});

  final String? refreshToken;
  final String? pushToken;

  Map<String, dynamic>? toJson() {
    if (refreshToken == null && pushToken == null) return null;
    return {
      if (refreshToken != null) 'refreshToken': refreshToken,
      if (pushToken != null) 'pushToken': pushToken,
    };
  }
}
