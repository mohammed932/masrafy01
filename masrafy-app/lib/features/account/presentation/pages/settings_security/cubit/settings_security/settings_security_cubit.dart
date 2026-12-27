import 'package:bloc/bloc.dart';
import 'package:freezed_annotation/freezed_annotation.dart';
import 'package:injectable/injectable.dart';

import 'package:app/core/features/biometric/domain/biometric_auth_result.dart';
import 'package:app/core/features/biometric/domain/biometric_service.dart';
import 'package:app/core/features/push/push_notification_service.dart';

part 'settings_security_state.dart';
part 'settings_security_cubit.freezed.dart';

/// Screen-scoped cubit for Settings & Security. Both switches are real and
/// async, so each has its own method: biometric login ([BiometricService])
/// confirms with the device before persisting; notifications
/// ([PushNotificationService], v37.12.0) asks the OS and registers or removes
/// this phone on the server. Language is handled app-wide by `LocaleCubit`,
/// not here.
@injectable
class SettingsSecurityCubit extends Cubit<SettingsSecurityState> {
  SettingsSecurityCubit(this._biometric, this._push)
      : super(const SettingsSecurityState());

  final BiometricService _biometric;
  final PushNotificationService _push;

  Future<void> load() async {
    final biometric = await _biometric.isEnabled;
    final notifications = await _push.isActive();
    emit(state.copyWith(
      biometricEnabled: biometric,
      notificationsEnabled: notifications,
    ));
  }

  /// Returns false when the phone blocks notifications for the app: the
  /// switch stays off and the page says where to allow them.
  Future<bool> setNotificationsEnabled(bool enable) async {
    // Flip at once so the switch answers the finger; settle on the result.
    emit(state.copyWith(notificationsEnabled: enable));
    final ok = await _push.setEnabled(enable);
    emit(state.copyWith(notificationsEnabled: enable && ok));
    return ok;
  }

  Future<void> setBiometricEnabled(bool enable, String confirmReason) async {
    if (!enable) {
      await _biometric.setEnabled(false);
      emit(state.copyWith(biometricEnabled: false));
      return;
    }
    if (!await _biometric.isDeviceCapable()) {
      emit(state.copyWith(biometricEnabled: false, biometricUnavailable: true));
      return;
    }
    final result = await _biometric.authenticate(reason: confirmReason);
    final confirmed = result == BiometricAuthResult.success;
    await _biometric.setEnabled(confirmed);
    emit(state.copyWith(biometricEnabled: confirmed));
  }
}
