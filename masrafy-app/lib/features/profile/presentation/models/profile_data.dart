import 'dart:typed_data';

import 'package:freezed_annotation/freezed_annotation.dart';

part 'profile_data.freezed.dart';

/// Full customer profile shown on the Profile view (Figma `4028:4449`).
///
/// Built from `GET /auth/me` and merged locally with what the Edit profile
/// screen saved, until the next `/me` read lands. National ID is a masked display string (the document is
/// captured via the uploader, not typed). Age is never stored — it is derived
/// from [birthday] (Principle XXXVII / A31).
@freezed
class ProfileData with _$ProfileData {
  const factory ProfileData({
    required String firstName,
    required String lastName,
    required DateTime lastPasswordChange,
    required DateTime birthday,
    required String nationalId,
    String? photoUrl,
    Uint8List? photoBytes,
    required String dialCode,
    required String phone,
    required String email,
    String? governorate,
    required String city,
    required String address,
  }) = _ProfileData;

  const ProfileData._();

  String get fullName => '$firstName $lastName'.trim();

  /// Whole months since the password was last changed (for the masked
  /// "Last changed N months ago" row).
  int get passwordChangedMonthsAgo {
    final days = DateTime.now().difference(lastPasswordChange).inDays;
    return days < 30 ? 0 : days ~/ 30;
  }

  /// Seed values mirroring the Figma profile mock.
  factory ProfileData.mock() => ProfileData(
        firstName: 'David',
        lastName: 'Iskandar',
        lastPasswordChange: DateTime.now().subtract(const Duration(days: 92)),
        birthday: DateTime(1992, 3, 15),
        nationalId: '29203150XXXXXXX',
        photoUrl: null,
        dialCode: '+20',
        phone: '1012345678',
        email: 'ahmed@example.com',
        governorate: 'cairo',
        city: 'Cairo',
        address: '12 Tahrir St',
      );
}
