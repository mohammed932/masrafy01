// coverage:ignore-file
// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'offer_documents_cubit.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

T _$identity<T>(T value) => value;

final _privateConstructorUsedError = UnsupportedError(
    'It seems like you constructed your class using `MyClass._()`. This constructor is only meant to be used by freezed and you are not supposed to need it nor use it.\nPlease check the documentation here for more information: https://github.com/rrousselGit/freezed#adding-getters-and-methods-to-our-models');

/// @nodoc
mixin _$OfferDocumentsState {
  String get applicationId => throw _privateConstructorUsedError;

  /// The offer's documents to upload here, in the order the bank listed them —
  /// the profile-held National ID keys removed.
  List<String> get documentKeys => throw _privateConstructorUsedError;

  /// The keys in [documentKeys] the bank marked optional: listed, never
  /// waited for.
  List<String> get optionalKeys => throw _privateConstructorUsedError;

  /// Whether the bank also asked for the National ID (shown as on file).
  bool get asksNationalId => throw _privateConstructorUsedError;

  /// Registry labels, by key. Empty until the read lands (or if it fails):
  /// the row then falls back to a readable form of the key.
  Map<String, PlatformEnumerationEntity> get labels =>
      throw _privateConstructorUsedError;
  Map<String, OfferDocumentStatus> get statuses =>
      throw _privateConstructorUsedError;

  /// The last upload failure. [errorSeq] moves on every failure so the same
  /// code twice in a row still reaches the screen's listener.
  Failure? get error => throw _privateConstructorUsedError;
  int get errorSeq => throw _privateConstructorUsedError;

  /// The customer ticked the contact consent above Send (v37.14.0). Sending
  /// waits on it as it waits on the required documents.
  bool get contactConsent => throw _privateConstructorUsedError;

  /// Create a copy of OfferDocumentsState
  /// with the given fields replaced by the non-null parameter values.
  @JsonKey(includeFromJson: false, includeToJson: false)
  $OfferDocumentsStateCopyWith<OfferDocumentsState> get copyWith =>
      throw _privateConstructorUsedError;
}

/// @nodoc
abstract class $OfferDocumentsStateCopyWith<$Res> {
  factory $OfferDocumentsStateCopyWith(
          OfferDocumentsState value, $Res Function(OfferDocumentsState) then) =
      _$OfferDocumentsStateCopyWithImpl<$Res, OfferDocumentsState>;
  @useResult
  $Res call(
      {String applicationId,
      List<String> documentKeys,
      List<String> optionalKeys,
      bool asksNationalId,
      Map<String, PlatformEnumerationEntity> labels,
      Map<String, OfferDocumentStatus> statuses,
      Failure? error,
      int errorSeq,
      bool contactConsent});
}

/// @nodoc
class _$OfferDocumentsStateCopyWithImpl<$Res, $Val extends OfferDocumentsState>
    implements $OfferDocumentsStateCopyWith<$Res> {
  _$OfferDocumentsStateCopyWithImpl(this._value, this._then);

  // ignore: unused_field
  final $Val _value;
  // ignore: unused_field
  final $Res Function($Val) _then;

  /// Create a copy of OfferDocumentsState
  /// with the given fields replaced by the non-null parameter values.
  @pragma('vm:prefer-inline')
  @override
  $Res call({
    Object? applicationId = null,
    Object? documentKeys = null,
    Object? optionalKeys = null,
    Object? asksNationalId = null,
    Object? labels = null,
    Object? statuses = null,
    Object? error = freezed,
    Object? errorSeq = null,
    Object? contactConsent = null,
  }) {
    return _then(_value.copyWith(
      applicationId: null == applicationId
          ? _value.applicationId
          : applicationId // ignore: cast_nullable_to_non_nullable
              as String,
      documentKeys: null == documentKeys
          ? _value.documentKeys
          : documentKeys // ignore: cast_nullable_to_non_nullable
              as List<String>,
      optionalKeys: null == optionalKeys
          ? _value.optionalKeys
          : optionalKeys // ignore: cast_nullable_to_non_nullable
              as List<String>,
      asksNationalId: null == asksNationalId
          ? _value.asksNationalId
          : asksNationalId // ignore: cast_nullable_to_non_nullable
              as bool,
      labels: null == labels
          ? _value.labels
          : labels // ignore: cast_nullable_to_non_nullable
              as Map<String, PlatformEnumerationEntity>,
      statuses: null == statuses
          ? _value.statuses
          : statuses // ignore: cast_nullable_to_non_nullable
              as Map<String, OfferDocumentStatus>,
      error: freezed == error
          ? _value.error
          : error // ignore: cast_nullable_to_non_nullable
              as Failure?,
      errorSeq: null == errorSeq
          ? _value.errorSeq
          : errorSeq // ignore: cast_nullable_to_non_nullable
              as int,
      contactConsent: null == contactConsent
          ? _value.contactConsent
          : contactConsent // ignore: cast_nullable_to_non_nullable
              as bool,
    ) as $Val);
  }
}

/// @nodoc
abstract class _$$OfferDocumentsStateImplCopyWith<$Res>
    implements $OfferDocumentsStateCopyWith<$Res> {
  factory _$$OfferDocumentsStateImplCopyWith(_$OfferDocumentsStateImpl value,
          $Res Function(_$OfferDocumentsStateImpl) then) =
      __$$OfferDocumentsStateImplCopyWithImpl<$Res>;
  @override
  @useResult
  $Res call(
      {String applicationId,
      List<String> documentKeys,
      List<String> optionalKeys,
      bool asksNationalId,
      Map<String, PlatformEnumerationEntity> labels,
      Map<String, OfferDocumentStatus> statuses,
      Failure? error,
      int errorSeq,
      bool contactConsent});
}

/// @nodoc
class __$$OfferDocumentsStateImplCopyWithImpl<$Res>
    extends _$OfferDocumentsStateCopyWithImpl<$Res, _$OfferDocumentsStateImpl>
    implements _$$OfferDocumentsStateImplCopyWith<$Res> {
  __$$OfferDocumentsStateImplCopyWithImpl(_$OfferDocumentsStateImpl _value,
      $Res Function(_$OfferDocumentsStateImpl) _then)
      : super(_value, _then);

  /// Create a copy of OfferDocumentsState
  /// with the given fields replaced by the non-null parameter values.
  @pragma('vm:prefer-inline')
  @override
  $Res call({
    Object? applicationId = null,
    Object? documentKeys = null,
    Object? optionalKeys = null,
    Object? asksNationalId = null,
    Object? labels = null,
    Object? statuses = null,
    Object? error = freezed,
    Object? errorSeq = null,
    Object? contactConsent = null,
  }) {
    return _then(_$OfferDocumentsStateImpl(
      applicationId: null == applicationId
          ? _value.applicationId
          : applicationId // ignore: cast_nullable_to_non_nullable
              as String,
      documentKeys: null == documentKeys
          ? _value._documentKeys
          : documentKeys // ignore: cast_nullable_to_non_nullable
              as List<String>,
      optionalKeys: null == optionalKeys
          ? _value._optionalKeys
          : optionalKeys // ignore: cast_nullable_to_non_nullable
              as List<String>,
      asksNationalId: null == asksNationalId
          ? _value.asksNationalId
          : asksNationalId // ignore: cast_nullable_to_non_nullable
              as bool,
      labels: null == labels
          ? _value._labels
          : labels // ignore: cast_nullable_to_non_nullable
              as Map<String, PlatformEnumerationEntity>,
      statuses: null == statuses
          ? _value._statuses
          : statuses // ignore: cast_nullable_to_non_nullable
              as Map<String, OfferDocumentStatus>,
      error: freezed == error
          ? _value.error
          : error // ignore: cast_nullable_to_non_nullable
              as Failure?,
      errorSeq: null == errorSeq
          ? _value.errorSeq
          : errorSeq // ignore: cast_nullable_to_non_nullable
              as int,
      contactConsent: null == contactConsent
          ? _value.contactConsent
          : contactConsent // ignore: cast_nullable_to_non_nullable
              as bool,
    ));
  }
}

/// @nodoc

class _$OfferDocumentsStateImpl extends _OfferDocumentsState {
  const _$OfferDocumentsStateImpl(
      {this.applicationId = '',
      final List<String> documentKeys = const <String>[],
      final List<String> optionalKeys = const <String>[],
      this.asksNationalId = false,
      final Map<String, PlatformEnumerationEntity> labels =
          const <String, PlatformEnumerationEntity>{},
      final Map<String, OfferDocumentStatus> statuses =
          const <String, OfferDocumentStatus>{},
      this.error,
      this.errorSeq = 0,
      this.contactConsent = false})
      : _documentKeys = documentKeys,
        _optionalKeys = optionalKeys,
        _labels = labels,
        _statuses = statuses,
        super._();

  @override
  @JsonKey()
  final String applicationId;

  /// The offer's documents to upload here, in the order the bank listed them —
  /// the profile-held National ID keys removed.
  final List<String> _documentKeys;

  /// The offer's documents to upload here, in the order the bank listed them —
  /// the profile-held National ID keys removed.
  @override
  @JsonKey()
  List<String> get documentKeys {
    if (_documentKeys is EqualUnmodifiableListView) return _documentKeys;
    // ignore: implicit_dynamic_type
    return EqualUnmodifiableListView(_documentKeys);
  }

  /// The keys in [documentKeys] the bank marked optional: listed, never
  /// waited for.
  final List<String> _optionalKeys;

  /// The keys in [documentKeys] the bank marked optional: listed, never
  /// waited for.
  @override
  @JsonKey()
  List<String> get optionalKeys {
    if (_optionalKeys is EqualUnmodifiableListView) return _optionalKeys;
    // ignore: implicit_dynamic_type
    return EqualUnmodifiableListView(_optionalKeys);
  }

  /// Whether the bank also asked for the National ID (shown as on file).
  @override
  @JsonKey()
  final bool asksNationalId;

  /// Registry labels, by key. Empty until the read lands (or if it fails):
  /// the row then falls back to a readable form of the key.
  final Map<String, PlatformEnumerationEntity> _labels;

  /// Registry labels, by key. Empty until the read lands (or if it fails):
  /// the row then falls back to a readable form of the key.
  @override
  @JsonKey()
  Map<String, PlatformEnumerationEntity> get labels {
    if (_labels is EqualUnmodifiableMapView) return _labels;
    // ignore: implicit_dynamic_type
    return EqualUnmodifiableMapView(_labels);
  }

  final Map<String, OfferDocumentStatus> _statuses;
  @override
  @JsonKey()
  Map<String, OfferDocumentStatus> get statuses {
    if (_statuses is EqualUnmodifiableMapView) return _statuses;
    // ignore: implicit_dynamic_type
    return EqualUnmodifiableMapView(_statuses);
  }

  /// The last upload failure. [errorSeq] moves on every failure so the same
  /// code twice in a row still reaches the screen's listener.
  @override
  final Failure? error;
  @override
  @JsonKey()
  final int errorSeq;

  /// The customer ticked the contact consent above Send (v37.14.0). Sending
  /// waits on it as it waits on the required documents.
  @override
  @JsonKey()
  final bool contactConsent;

  @override
  String toString() {
    return 'OfferDocumentsState(applicationId: $applicationId, documentKeys: $documentKeys, optionalKeys: $optionalKeys, asksNationalId: $asksNationalId, labels: $labels, statuses: $statuses, error: $error, errorSeq: $errorSeq, contactConsent: $contactConsent)';
  }

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        (other.runtimeType == runtimeType &&
            other is _$OfferDocumentsStateImpl &&
            (identical(other.applicationId, applicationId) ||
                other.applicationId == applicationId) &&
            const DeepCollectionEquality()
                .equals(other._documentKeys, _documentKeys) &&
            const DeepCollectionEquality()
                .equals(other._optionalKeys, _optionalKeys) &&
            (identical(other.asksNationalId, asksNationalId) ||
                other.asksNationalId == asksNationalId) &&
            const DeepCollectionEquality().equals(other._labels, _labels) &&
            const DeepCollectionEquality().equals(other._statuses, _statuses) &&
            (identical(other.error, error) || other.error == error) &&
            (identical(other.errorSeq, errorSeq) ||
                other.errorSeq == errorSeq) &&
            (identical(other.contactConsent, contactConsent) ||
                other.contactConsent == contactConsent));
  }

  @override
  int get hashCode => Object.hash(
      runtimeType,
      applicationId,
      const DeepCollectionEquality().hash(_documentKeys),
      const DeepCollectionEquality().hash(_optionalKeys),
      asksNationalId,
      const DeepCollectionEquality().hash(_labels),
      const DeepCollectionEquality().hash(_statuses),
      error,
      errorSeq,
      contactConsent);

  /// Create a copy of OfferDocumentsState
  /// with the given fields replaced by the non-null parameter values.
  @JsonKey(includeFromJson: false, includeToJson: false)
  @override
  @pragma('vm:prefer-inline')
  _$$OfferDocumentsStateImplCopyWith<_$OfferDocumentsStateImpl> get copyWith =>
      __$$OfferDocumentsStateImplCopyWithImpl<_$OfferDocumentsStateImpl>(
          this, _$identity);
}

abstract class _OfferDocumentsState extends OfferDocumentsState {
  const factory _OfferDocumentsState(
      {final String applicationId,
      final List<String> documentKeys,
      final List<String> optionalKeys,
      final bool asksNationalId,
      final Map<String, PlatformEnumerationEntity> labels,
      final Map<String, OfferDocumentStatus> statuses,
      final Failure? error,
      final int errorSeq,
      final bool contactConsent}) = _$OfferDocumentsStateImpl;
  const _OfferDocumentsState._() : super._();

  @override
  String get applicationId;

  /// The offer's documents to upload here, in the order the bank listed them —
  /// the profile-held National ID keys removed.
  @override
  List<String> get documentKeys;

  /// The keys in [documentKeys] the bank marked optional: listed, never
  /// waited for.
  @override
  List<String> get optionalKeys;

  /// Whether the bank also asked for the National ID (shown as on file).
  @override
  bool get asksNationalId;

  /// Registry labels, by key. Empty until the read lands (or if it fails):
  /// the row then falls back to a readable form of the key.
  @override
  Map<String, PlatformEnumerationEntity> get labels;
  @override
  Map<String, OfferDocumentStatus> get statuses;

  /// The last upload failure. [errorSeq] moves on every failure so the same
  /// code twice in a row still reaches the screen's listener.
  @override
  Failure? get error;
  @override
  int get errorSeq;

  /// The customer ticked the contact consent above Send (v37.14.0). Sending
  /// waits on it as it waits on the required documents.
  @override
  bool get contactConsent;

  /// Create a copy of OfferDocumentsState
  /// with the given fields replaced by the non-null parameter values.
  @override
  @JsonKey(includeFromJson: false, includeToJson: false)
  _$$OfferDocumentsStateImplCopyWith<_$OfferDocumentsStateImpl> get copyWith =>
      throw _privateConstructorUsedError;
}
