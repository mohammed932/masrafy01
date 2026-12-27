import 'dart:typed_data';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:app/core/enums/request_state.dart';
import 'package:app/core/features/id_capture/id_thumbnail.dart';
import 'package:app/features/profile/presentation/models/profile_data.dart';
import 'package:app/features/profile/presentation/pages/profile/cubit/profile_edit/profile_edit_cubit.dart';

void main() {
  group('idThumbnail precedence', () {
    final bytes = Uint8List.fromList([1, 2, 3, 4]);
    const url = 'https://example.invalid/front.jpg?sig=abc';

    test('nothing available renders no image (tile falls back to its icon)', () {
      expect(idThumbnail(null, null), isNull);
    });

    test('captured bytes are used when only they exist', () {
      expect(idThumbnail(bytes, null), isA<MemoryImage>());
    });

    test('presigned url is used when only it exists', () {
      expect(idThumbnail(null, url), isA<CachedNetworkImageProvider>());
    });

    test('bytes beat the url — the shot just taken is never stale', () {
      expect(idThumbnail(bytes, url), isA<MemoryImage>());
    });

    test('empty bytes and empty url are treated as absent, not as an image', () {
      expect(idThumbnail(Uint8List(0), null), isNull);
      expect(idThumbnail(null, ''), isNull);
      expect(idThumbnail(Uint8List(0), url), isA<CachedNetworkImageProvider>());
    });
  });

  group('ProfileEditState', () {
    test('does not claim the National ID is on file before the server says so',
        () {
      // Regression: the flags were once hardcoded `true`, so every customer —
      // including one with no documents at all — saw two green "Uploaded"
      // ticks the moment the edit screen opened. Only the server knows.
      expect(const ProfileEditState().frontUploaded, isFalse);
      expect(const ProfileEditState().backUploaded, isFalse);
      expect(
        const ProfileEditState(frontUploaded: true, backUploaded: true)
            .idOnFile,
        isFalse,
        reason: 'flags without a status read are not an answer',
      );
      expect(
        const ProfileEditState(
          frontUploaded: true,
          backUploaded: true,
          docsStatus: RequestState.loaded,
        ).idOnFile,
        isTrue,
      );
    });

    test('applyTo carries the edited fields and keeps the rest', () {
      final base = ProfileData.mock();
      final merged = const ProfileEditState(
        firstName: ' Nour ',
        lastName: 'Ibrahim',
        email: '',
      ).applyTo(base);

      expect(merged.firstName, 'Nour');
      expect(merged.lastName, 'Ibrahim');
      expect(merged.email, base.email, reason: 'blank email = unchanged');
      expect(merged.birthday, base.birthday);
      expect(merged.phone, base.phone);
    });
  });
}
