import 'dart:async';

import 'package:dartz/dartz.dart';
import 'package:injectable/injectable.dart';

import '../../../../core/architecture/base_usecase.dart';
import '../../../../core/features/push/push_notification_service.dart';
import '../../../../core/result/failure.dart';
import '../../../../core/storage/customer_session_storage.dart';
import '../../data/models/request/login/login_request.dart';
import '../../data/models/request/login/logout_request.dart';
import '../../data/models/request/signup/signup_request.dart';
import '../entities/customer_entity.dart';
import '../repositories/auth_repository.dart';

/// Constitution Principle XXX — one usecase per feature; one method per
/// action. Side effects that DON'T belong to the repository (secure-
/// storage save/clear) live here so the repo stays a thin
/// network-mapping forwarder, matching the masrafy convention.
@injectable
class AuthUseCase extends BaseUseCase<AuthRepository> {
  AuthUseCase(super.repository, this._session, this._push);

  final CustomerSessionStorage _session;
  final PushNotificationService _push;

  Future<Either<Failure, CustomerSessionEntity>> login(LoginRequest request) async {
    final result = await repository.login(request);
    await result.fold(
      (_) async {},
      (session) => _session.save(
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        customerId: session.customer.id,
      ),
    );
    return result;
  }

  Future<Either<Failure, CustomerSessionEntity>> signup(SignupRequest request) async {
    final result = await repository.signup(request);
    await result.fold(
      (_) async {},
      (session) => _session.save(
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        customerId: session.customer.id,
      ),
    );
    return result;
  }

  Future<Either<Failure, CustomerEntity>> me() => repository.me();

  Future<Either<Failure, Unit>> logout() async {
    final refresh = await _session.readRefreshToken();
    // Local clear is authoritative and must not wait on the network — fire
    // the remote revoke in the background so a slow/unreachable server
    // can't stall sign-out.
    unawaited(repository.logout(
      LogoutRequest(refreshToken: refresh, pushToken: _push.tokenForSignOut),
    ));
    await _session.clear();
    // The server forgets this install with the logout above; killing the token at Firebase
    // makes sure nothing for this account reaches the phone again (v37.12.0).
    unawaited(_push.onSignedOut());
    return const Right(unit);
  }
}
