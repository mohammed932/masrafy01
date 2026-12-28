part of 'offer_documents_cubit.dart';

/// Where one required document stands on this visit. `failed`: its last
/// upload did not go through (shown on the row, so it is not mistaken for one
/// never tried); tapping it tries again.
enum OfferDocumentStatus { missing, uploading, uploaded, failed }

/// The National ID keys a bank program may list. They are collected on the
/// customer's PROFILE (front + back, the select-offer gate) rather than per
/// application, so this screen shows them as already on file instead of asking
/// for them a second time. A bank program lists only the two sides now;
/// `national_id` stays for offers made before it was retired (an offer's
/// document list is frozen).
const Set<String> kProfileHeldDocumentKeys = {
  'national_id',
  'NATIONAL_ID_FRONT',
  'NATIONAL_ID_BACK',
};

/// State for the offer's documents screen. Data shape and every derivation live
/// here (Principle XXXI).
@freezed
class OfferDocumentsState with _$OfferDocumentsState {
  const factory OfferDocumentsState({
    @Default('') String applicationId,

    /// The offer's documents to upload here, in the order the bank listed them —
    /// the profile-held National ID keys removed. Required first, then optional.
    @Default(<String>[]) List<String> documentKeys,

    /// The keys in [documentKeys] the bank marked optional: listed, never
    /// waited for.
    @Default(<String>[]) List<String> optionalKeys,

    /// Whether the bank also asked for the National ID (shown as on file).
    @Default(false) bool asksNationalId,

    /// Registry labels, by key. Empty until the read lands (or if it fails):
    /// the row then falls back to a readable form of the key.
    @Default(<String, PlatformEnumerationEntity>{})
    Map<String, PlatformEnumerationEntity> labels,
    @Default(<String, OfferDocumentStatus>{})
    Map<String, OfferDocumentStatus> statuses,

    /// The last upload failure. [errorSeq] moves on every failure so the same
    /// code twice in a row still reaches the screen's listener.
    Failure? error,
    @Default(0) int errorSeq,

    /// The customer ticked the contact consent above Send (v37.14.0). Sending
    /// waits on it as it waits on the required documents.
    @Default(false) bool contactConsent,
  }) = _OfferDocumentsState;

  const OfferDocumentsState._();

  OfferDocumentStatus statusOf(String key) =>
      statuses[key] ?? OfferDocumentStatus.missing;

  bool isOptional(String key) => optionalKeys.contains(key);

  /// The documents the application cannot be sent without.
  List<String> get requiredKeys =>
      documentKeys.where((k) => !isOptional(k)).toList();

  /// Counts the REQUIRED documents only: an optional one never holds the
  /// application back, so it is not part of "n of N" or "n left".
  int get total => requiredKeys.length;

  int get uploadedCount => requiredKeys
      .where((k) => statusOf(k) == OfferDocumentStatus.uploaded)
      .length;

  bool get isUploading =>
      statuses.values.any((s) => s == OfferDocumentStatus.uploading);

  /// Every required document is in and nothing is still in flight.
  bool get canSubmit => uploadedCount == total && !isUploading;

  /// The documents allow sending AND the customer agreed to be contacted —
  /// what enables Send. Its `true` result tells the offer screen both held.
  bool get canSend => canSubmit && contactConsent;

  /// 0…1 for the progress bar.
  double get progress => total == 0 ? 1 : uploadedCount / total;

  String labelOf(String key, {required bool isArabic}) =>
      labels[key]?.label(isArabic: isArabic) ?? _humanize(key);

  /// `bank_statement` → `Bank statement`. Last resort only.
  static String _humanize(String key) {
    if (key.isEmpty) return key;
    final spaced = key.replaceAll('_', ' ').toLowerCase();
    return spaced[0].toUpperCase() + spaced.substring(1);
  }
}
