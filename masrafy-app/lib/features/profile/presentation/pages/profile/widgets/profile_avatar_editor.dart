import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';

import 'profile_avatar.dart';

/// Editable avatar (Fresh Edit profile): the ringed [ProfileAvatar] with a
/// 40px blue camera button over its bottom-end edge, cut out of [plateColor]
/// (the card it sits on). Tapping picks + uploads a new photo; [uploading]
/// covers the picture with a spinner while the upload runs. Flow-local
/// (Principle XXXII).
class ProfileAvatarEditor extends StatelessWidget {
  const ProfileAvatarEditor({
    super.key,
    required this.onTap,
    required this.semanticLabel,
    required this.plateColor,
    this.imageUrl,
    this.imageBytes,
    this.uploading = false,
    this.size = 72,
  });

  final VoidCallback onTap;
  final String semanticLabel;
  final Color plateColor;
  final String? imageUrl;
  final Uint8List? imageBytes;
  final bool uploading;
  final double size;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final side = size.r;
    final button = 40.r;

    return MasrafyPressable(
      onTap: uploading ? null : onTap,
      scale: 0.95,
      semanticLabel: semanticLabel,
      child: SizedBox(
        width: side,
        height: side,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            ProfileAvatar(
              size: side,
              fallbackUrl: imageUrl,
              imageBytes: imageBytes,
            ),
            if (uploading)
              Positioned.fill(
                child: Container(
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: colors.bg.mask,
                  ),
                  alignment: Alignment.center,
                  child: SizedBox(
                    width: 22.r,
                    height: 22.r,
                    child: CircularProgressIndicator(
                      strokeWidth: 2.4,
                      color: colors.white,
                    ),
                  ),
                ),
              ),
            PositionedDirectional(
              bottom: -6.r,
              end: -6.r,
              child: Container(
                width: button,
                height: button,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: colors.primary.main,
                  border: Border.all(color: plateColor, width: 3),
                ),
                child: Icon(
                  Icons.photo_camera_outlined,
                  size: 18.r,
                  color: colors.white,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
