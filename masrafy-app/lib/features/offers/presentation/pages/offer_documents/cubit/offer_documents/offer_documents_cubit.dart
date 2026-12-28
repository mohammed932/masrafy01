import 'package:bloc/bloc.dart';
import 'package:freezed_annotation/freezed_annotation.dart';
import 'package:image_picker/image_picker.dart';
import 'package:injectable/injectable.dart';

import 'package:app/core/features/platform_enumerations/domain/entities/platform_enumeration_entity.dart';
import 'package:app/core/features/platform_enumerations/domain/usecases/platform_enumerations_usecase.dart';
import 'package:app/core/result/failure.dart';
import 'package:app/core/utils/image_pick.dart';
import 'package:app/core/widgets/bottom_sheets/masrafy_photo_source_sheet.dart';
import 'package:app/features/applications/data/models/request/application_document_upload_request.dart';
import 'package:app/features/applications/domain/usecases/applications_usecase.dart';

part 'offer_documents_cubit.freezed.dart';
part 'offer_documents_state.dart';

/// The documents a chosen offer's bank asks for, uploaded against the
/// application BEFORE the offer is selected: the customer picks an offer, proves
/// they are who they say (the National ID gate on their profile), then hands
/// over the papers the bank listed — HR letter, bank statement, utility bill… —
/// and only then is the application sent (select-offer).
///
/// Each upload is presign → PUT → confirm through the customer-scoped
/// application documents endpoints, filed under the registry key the bank
/// program listed, so the admin's document review shows it on that line.
/// Orchestration only (Principle XXXI); the screen pushes nothing from here.
@injectable
class OfferDocumentsCubit extends Cubit<OfferDocumentsState> {
  OfferDocumentsCubit(this._applications, this._enumerations)
      : super(const OfferDocumentsState());

  final ApplicationsUseCase _applications;
  final PlatformEnumerationsUseCase _enumerations;
  final MasrafyImagePicker _picker = MasrafyImagePicker();

  /// Open the screen on [applicationId] for the bank's [requiredDocuments]
  /// and [optionalDocuments]. A key in both is required.
  Future<void> start({
    required String applicationId,
    required List<String> requiredDocuments,
    List<String> optionalDocuments = const [],
  }) async {
    final keys = <String>[];
    final optional = <String>[];
    for (final key in [...requiredDocuments, ...optionalDocuments]) {
      if (kProfileHeldDocumentKeys.contains(key) || keys.contains(key)) {
        continue;
      }
      keys.add(key);
      if (!requiredDocuments.contains(key)) optional.add(key);
    }
    emit(state.copyWith(
      applicationId: applicationId,
      documentKeys: keys,
      optionalKeys: optional,
      asksNationalId: [...requiredDocuments, ...optionalDocuments]
          .any(kProfileHeldDocumentKeys.contains),
    ));
    final res = await _enumerations.byType(EnumerationTypes.requiredDocument);
    res.fold(
      // Labels are a nicety: the rows already read without them.
      (_) {},
      (list) => emit(state.copyWith(labels: {for (final e in list) e.key: e})),
    );
  }

  /// The consent box above Send (v37.14.0).
  void setContactConsent(bool value) =>
      emit(state.copyWith(contactConsent: value));

  /// Pick one page for [key] from [source] and upload it. Cancelling is silent;
  /// re-uploading an uploaded document replaces what the bank will look at.
  Future<void> pickAndUpload(String key, PhotoPickSource source) async {
    if (state.statusOf(key) == OfferDocumentStatus.uploading) return;
    final result = await _picker.pick(
      source == PhotoPickSource.camera ? ImageSource.camera : ImageSource.gallery,
      ImagePickProfile.document,
    );
    final PickedImage image;
    switch (result) {
      case ImagePickCancelled():
        return;
      case ImagePickTooLarge():
        _fail(const LocalFailure(code: 'IMAGE_TOO_LARGE'));
        return;
      case ImagePickSuccess(image: final picked):
        image = picked;
    }

    final before = state.statusOf(key);
    _setStatus(key, OfferDocumentStatus.uploading);
    final res = await _applications.uploadDocument(
      UploadApplicationDocumentRequest(
        applicationId: state.applicationId,
        documentType: key,
        bytes: image.bytes,
        contentType: image.contentType,
        filename: image.filename,
      ),
    );
    res.fold(
      (failure) {
        // A failed REPLACE leaves the first upload standing; a failed first
        // upload says so on its row instead of looking untouched.
        _setStatus(
          key,
          before == OfferDocumentStatus.uploaded
              ? OfferDocumentStatus.uploaded
              : OfferDocumentStatus.failed,
        );
        _fail(failure);
      },
      (_) => _setStatus(key, OfferDocumentStatus.uploaded),
    );
  }

  void _setStatus(String key, OfferDocumentStatus status) =>
      emit(state.copyWith(statuses: {...state.statuses, key: status}));

  void _fail(Failure failure) => emit(
        state.copyWith(error: failure, errorSeq: state.errorSeq + 1),
      );
}
