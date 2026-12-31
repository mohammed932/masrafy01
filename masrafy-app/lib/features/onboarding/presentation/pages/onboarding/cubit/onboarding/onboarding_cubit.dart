import 'package:bloc/bloc.dart';
import 'package:flutter/foundation.dart';
import 'package:freezed_annotation/freezed_annotation.dart';
import 'package:injectable/injectable.dart';

import 'package:app/core/cache/shared_prefs_service.dart';
import 'package:app/core/enums/request_state.dart';
import 'package:app/core/enums/storage_keys.dart';
import 'package:app/core/result/failure.dart';
import 'package:app/core/services/google_signin_service.dart';
import 'package:app/features/auth/data/models/request/social/social_signin_request.dart';
import 'package:app/features/auth/domain/entities/customer_entity.dart';
import 'package:app/features/auth/domain/usecases/customer_auth_usecase.dart';

part 'onboarding_cubit.freezed.dart';
part 'onboarding_state.dart';

/// First-launch intro carousel (Figma `71:256` / `71:188` / `71:221`).
/// Tracks the active slide for the stepper + button mode, and persists the
/// `onboardingCompleted` flag (Skip, Sign in or Google) so the splash gate
/// skips onboarding on subsequent launches. The final slide's Google button
/// signs in exactly as the sign-in screen's does. Orchestration only — the
/// actual PageView animation is owned by the view (Principle XXXI).
@injectable
class OnboardingCubit extends Cubit<OnboardingState> {
  OnboardingCubit(this._prefs, this._customerAuth, this._google)
      : super(const OnboardingState());

  final SharedPrefsService _prefs;
  final CustomerAuthUseCase _customerAuth;
  final GoogleSignInService _google;

  void pageChanged(int index) => emit(state.copyWith(pageIndex: index));

  /// Marks onboarding done and signals the view to route to Login.
  Future<void> finish() async {
    await _markSeen();
    emit(state.copyWith(completed: true));
  }

  /// Google SOCIAL sign-in, the same flow as the sign-in screen's button:
  /// emits loading → loaded(session) / error, and the view routes the session
  /// through the shared post-sign-in gate. A cancelled account chooser returns
  /// to idle silently (no error toast). Onboarding counts as seen once signed
  /// in, so a later sign-out lands on Login, not the carousel.
  Future<void> signInWithGoogle() async {
    if (state.isGoogleBusy) return;
    emit(state.copyWith(googleStatus: RequestState.loading, error: null));
    try {
      final tokens = await _google.obtainTokens();
      if (tokens == null) {
        // No ID token: the user dismissed the Google account chooser (the usual
        // case) or the native token request failed. Back to idle, no toast.
        emit(state.copyWith(googleStatus: RequestState.initial));
        return;
      }
      final res = await _customerAuth.signInWithGoogle(
        SocialGoogleSignInRequest(idToken: tokens.idToken),
      );
      await res.fold(
        (err) async => emit(
          state.copyWith(googleStatus: RequestState.error, error: err),
        ),
        (session) async {
          await _markSeen();
          emit(state.copyWith(
            googleStatus: RequestState.loaded,
            session: session,
            error: null,
          ));
        },
      );
    } catch (e) {
      // Native Google-side failure (e.g. PlatformException DEVELOPER_ERROR when
      // the SHA-1 / client id is misregistered). Surface as a typed error so the
      // page shows a toast instead of the spinner hanging.
      if (kDebugMode) debugPrint('Google sign-in failed: $e');
      emit(state.copyWith(
        googleStatus: RequestState.error,
        error: const ServerFailure(code: 'SOCIAL_SIGN_IN_FAILED'),
      ));
    }
  }

  Future<void> _markSeen() =>
      _prefs.setString(StorageKeys.onboardingCompleted.name, 'true');
}
