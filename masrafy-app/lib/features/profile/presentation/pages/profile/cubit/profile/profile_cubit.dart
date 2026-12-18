import 'dart:async';

import 'package:bloc/bloc.dart';
import 'package:freezed_annotation/freezed_annotation.dart';
import 'package:injectable/injectable.dart';

import 'package:app/core/enums/request_state.dart';
import 'package:app/core/features/customer_photo/customer_photo_store.dart';
import 'package:app/core/result/failure.dart';
import 'package:app/features/auth/domain/usecases/customer_auth_usecase.dart';
import 'package:app/features/profile/domain/entities/customer_profile_entity.dart';
import 'package:app/features/profile/domain/usecases/profile_usecase.dart';
import 'package:app/features/profile/presentation/models/profile_data.dart';

part 'profile_cubit.freezed.dart';
part 'profile_state.dart';

/// Holds the currently-authenticated customer's profile (Fresh Profile).
/// Loads from `GET /api/v1/auth/me` (shimmer while loading, Principle XXXIV)
/// plus the National-ID status for the pill under the name, and merges the
/// Edit profile screen's result locally. Pure orchestration; the display shape
/// + derivations live on [ProfileData] (Principle XXXI).
@injectable
class ProfileCubit extends Cubit<ProfileState> {
  ProfileCubit(this._useCase, this._customerAuth, this._photos)
      : super(const ProfileState());

  final ProfileUseCase _useCase;
  final CustomerAuthUseCase _customerAuth;
  final CustomerPhotoStore _photos;

  /// Re-pulls `/me`. [silent] refreshes in place — no shimmer, and a failure
  /// leaves the currently-shown profile standing instead of blanking it into an
  /// error state. Used when coming back from an edit screen, where something is
  /// already on screen and replacing it with a skeleton would read as a reset.
  Future<void> load({bool silent = false}) async {
    final hasData = state.data != null;
    if (!silent || !hasData) {
      emit(state.copyWith(status: RequestState.loading, error: null));
    }
    unawaited(_loadIdStatus());
    final res = await _useCase.getMe();
    res.fold(
      (err) {
        if (silent && hasData) return;
        emit(state.copyWith(status: RequestState.error, error: err));
      },
      (customer) {
        // Feed the app-wide avatar its canonical URL, so screens opened later
        // (and later app runs, where no picked bytes exist) still paint it.
        _photos.publishRemote(customer.photoUrl);
        emit(state.copyWith(
          status: RequestState.loaded,
          data: _toProfileData(customer),
          error: null,
        ));
      },
    );
  }

  /// Both National-ID sides on file? A failed read leaves the last answer
  /// standing (or unknown) — never "missing" off a request that never landed.
  Future<void> _loadIdStatus() async {
    final res = await _customerAuth.profileDocumentsStatus();
    res.fold(
      (_) {},
      (s) => emit(
        state.copyWith(idOnFile: s.nationalIdFront && s.nationalIdBack),
      ),
    );
  }

  /// Merge the Edit profile result in place, before the `/me` re-read lands.
  void apply(ProfileData updated) {
    if (state.data == null) return;
    emit(state.copyWith(data: updated));
  }

  /// Maps the backend customer onto the screen's display model. Fields the
  /// backend has no source for (National ID number, address, password-changed
  /// date) are left blank — their rows are hidden on the Profile screen.
  static ProfileData _toProfileData(CustomerProfileEntity c) {
    final phone = _splitPhone(c.phone);
    return ProfileData(
      firstName: c.firstName,
      lastName: c.lastName,
      lastPasswordChange: DateTime.now(),
      // Profile is only reachable once complete (Principle XXXVII), so birthday
      // is always set; the fallback is a defensive guard only.
      birthday: c.birthday ?? DateTime(2000, 1, 1),
      nationalId: '',
      photoUrl: c.photoUrl,
      dialCode: phone.$1,
      phone: phone.$2,
      email: c.email ?? '',
      governorate: (c.governorate != null && c.governorate!.isNotEmpty)
          ? c.governorate
          : null,
      city: c.city ?? '',
      address: c.address ?? '',
    );
  }

  /// Splits a stored phone (`+201012345678`) into (`+20`, `1012345678`).
  /// Falls back to `+20` when no country code prefix is present.
  static (String, String) _splitPhone(String phone) {
    final p = phone.trim();
    if (p.startsWith('+20')) return ('+20', p.substring(3));
    if (p.startsWith('+')) {
      final cut = p.length >= 3 ? 3 : p.length;
      return (p.substring(0, cut), p.substring(cut));
    }
    return ('+20', p);
  }
}
