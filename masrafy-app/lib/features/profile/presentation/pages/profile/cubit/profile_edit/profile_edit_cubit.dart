import 'dart:typed_data';

import 'package:bloc/bloc.dart';
import 'package:freezed_annotation/freezed_annotation.dart';
import 'package:image_picker/image_picker.dart';
import 'package:injectable/injectable.dart';

import 'package:flutter/widgets.dart';

import 'package:app/core/enums/request_state.dart';
import 'package:app/core/features/customer_photo/customer_photo_store.dart';
import 'package:app/core/features/id_capture/id_thumbnail.dart';
import 'package:app/core/result/failure.dart';
import 'package:app/core/utils/image_pick.dart';
import 'package:app/core/utils/validators.dart';
import 'package:app/core/widgets/bottom_sheets/masrafy_photo_source_sheet.dart';
import 'package:app/features/auth/data/models/request/profile/complete_profile_request.dart';
import 'package:app/features/auth/domain/usecases/customer_auth_usecase.dart';
import 'package:app/features/profile/data/models/request/update_profile_request.dart';
import 'package:app/features/profile/domain/usecases/profile_usecase.dart';
import 'package:app/features/profile/presentation/models/profile_data.dart';

part 'profile_edit_cubit.freezed.dart';
part 'profile_edit_state.dart';

/// Text fields editable on the Edit profile screen. Phone and birthday are
/// shown but never edited here (both immutable), so neither is in this enum.
enum ProfileEditField { firstName, lastName, email }

/// Drives the one Edit profile screen (Fresh): names, email, photo and the
/// National ID, saved by one "Save changes". Seeded once from the route's
/// [ProfileData]; on save the page pops [ProfileEditState.applyTo]. The avatar
/// picks + uploads a new photo through the shared customer-photo pipeline
/// (presign → S3 PUT → confirm). Pure orchestration — `canSave` + the merged
/// profile live on the state (Principle XXXI).
@injectable
class ProfileEditCubit extends Cubit<ProfileEditState> {
  ProfileEditCubit(this._customerAuth, this._profile, this._photos)
      : super(const ProfileEditState());

  final CustomerAuthUseCase _customerAuth;
  final ProfileUseCase _profile;
  final CustomerPhotoStore _photos;
  final MasrafyImagePicker _picker = MasrafyImagePicker();

  /// Seed from the current profile (called once in the page's provider).
  ///
  /// National-ID flags are deliberately NOT seeded: the server is the only
  /// thing that knows, so they start `false` and [loadDocumentsStatus] fills
  /// them in.
  void seed(ProfileData d) => emit(state.copyWith(
        firstName: d.firstName,
        lastName: d.lastName,
        email: d.email,
        birthday: d.birthday,
        photoUrl: d.photoUrl,
      ));

  /// Text-field edits. Exhaustive over [ProfileEditField] — no
  /// `default:` (the cast target is explicit per case).
  void updateField(ProfileEditField field, Object value) {
    switch (field) {
      case ProfileEditField.firstName:
        emit(state.copyWith(firstName: value as String));
      case ProfileEditField.lastName:
        emit(state.copyWith(lastName: value as String));
      case ProfileEditField.email:
        emit(state.copyWith(email: value as String));
    }
  }

  /// Picks an image from [source] and uploads it as the profile photo. The
  /// picked bytes are kept for instant preview and carried back to the Profile
  /// view via the draft.
  Future<void> pickAndUploadPhoto(PhotoPickSource source) async {
    final picked = await _pick(source);
    if (picked == null) return;
    emit(state.copyWith(photoUploading: true, photoError: null));
    final res = await _customerAuth.uploadProfilePhoto(
      UploadAssetRequest(bytes: picked.bytes, contentType: picked.contentType),
    );
    res.fold(
      (err) => emit(state.copyWith(photoUploading: false, photoError: err)),
      (_) {
        // Broadcast before emitting: every other screen holding the avatar
        // repaints from the same bytes, so leaving this screen by ANY route
        // (Save, back chip, swipe, system back) already shows the new photo.
        _photos.publishUpload(picked.bytes);
        emit(state.copyWith(photoUploading: false, photoBytes: picked.bytes));
      },
    );
  }

  /// Pre-checks the National-ID tiles from the server's document status so they
  /// reflect what is already on file (mirrors `ApplyDocumentsCubit.load`).
  ///
  /// A failure is still non-blocking — the user can upload regardless — but it
  /// is no longer invisible: [docsStatus] goes to `error` so the tiles say the
  /// check failed instead of silently reading as "nothing uploaded". Both
  /// flags are always written from the response, never merged into whatever
  /// was there before.
  Future<void> loadDocumentsStatus() async {
    emit(state.copyWith(docsStatus: RequestState.loading));
    final res = await _customerAuth.profileDocumentsStatus();
    res.fold(
      (_) => emit(state.copyWith(docsStatus: RequestState.error)),
      (status) => emit(state.copyWith(
        docsStatus: RequestState.loaded,
        frontUploaded: status.nationalIdFront,
        backUploaded: status.nationalIdBack,
        frontUrl: status.nationalIdFrontUrl,
        backUrl: status.nationalIdBackUrl,
      )),
    );
  }

  /// Uploads one already-captured National-ID side through the customer-scoped
  /// pipeline (presign → S3 PUT → confirm). Emits onto the per-side uploading
  /// flag + [docError]; on success flips the side's uploaded flag. The image
  /// comes from the framed camera page, which the screen pushes — a cubit must
  /// not navigate (Principle XXXI: orchestration only).
  Future<void> uploadNationalId({
    required bool front,
    required PickedImage image,
  }) async {
    if (front ? state.frontUploading : state.backUploading) return;
    emit(front
        ? state.copyWith(frontUploading: true, docError: null)
        : state.copyWith(backUploading: true, docError: null));
    final res = await _customerAuth.uploadNationalIdSide(
      UploadNationalIdRequest(
        documentType: front ? 'NATIONAL_ID_FRONT' : 'NATIONAL_ID_BACK',
        bytes: image.bytes,
        contentType: image.contentType,
        filename: image.filename,
      ),
    );
    res.fold(
      (err) => emit(front
          ? state.copyWith(frontUploading: false, docError: err)
          : state.copyWith(backUploading: false, docError: err)),
      // Bytes are kept so the tile shows the shot immediately. Re-reading the
      // status just to obtain a presigned URL for a picture already in memory
      // would put a spinner between the capture and seeing it.
      (_) => emit(front
          ? state.copyWith(
              frontUploading: false,
              frontUploaded: true,
              frontBytes: image.bytes,
            )
          : state.copyWith(
              backUploading: false,
              backUploaded: true,
              backBytes: image.bytes,
            )),
    );
  }

  /// Persists names + email in ONE `PATCH /auth/profile` (partial scalar
  /// edit; phone and birthday are never sent — both immutable, Principles XIII
  /// and XXXVII). A blank email is omitted rather than sent: the backend
  /// rejects blank optional scalars, so blank means "leave unchanged". On
  /// success flips [saved] so the page pops the merged profile back.
  Future<void> save() async {
    if (!state.canSave) return;
    emit(state.copyWith(saving: true, saveError: null));
    final email = state.email.trim();
    final res = await _profile.updateProfile(
      UpdateProfileRequest(
        firstName: state.firstName.trim(),
        lastName: state.lastName.trim(),
        email: email.isEmpty ? null : email,
      ),
    );
    res.fold(
      (err) => emit(state.copyWith(saving: false, saveError: err)),
      (_) => emit(state.copyWith(saving: false, saved: true)),
    );
  }

  /// Avatar pick — the only surface still using the OS camera/gallery picker
  /// (National ID goes through the framed in-app camera instead). Over-budget
  /// files surface on [photoError]; cancelling is silent.
  Future<PickedImage?> _pick(PhotoPickSource source) async {
    final result = await _picker.pick(
      source == PhotoPickSource.camera
          ? ImageSource.camera
          : ImageSource.gallery,
      ImagePickProfile.avatar,
    );
    switch (result) {
      case ImagePickCancelled():
        return null;
      case ImagePickTooLarge():
        emit(state.copyWith(
          photoError: const LocalFailure(code: 'IMAGE_TOO_LARGE'),
        ));
        return null;
      case ImagePickSuccess(:final image):
        return image;
    }
  }
}
