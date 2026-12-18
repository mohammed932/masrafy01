import 'dart:typed_data';

import 'package:flutter/material.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/widgets/common/masrafy_avatar.dart';
import 'package:app/core/widgets/common/masrafy_customer_avatar.dart';

/// The customer's photo as the Fresh profile screens draw it: a circle with a
/// 3px plate-coloured edge inside a 1px blue ring, so the picture lifts off
/// whatever it sits on. Store-backed ([MasrafyCustomerAvatar]) so a photo
/// uploaded anywhere shows here at once; [imageBytes] — a photo just picked
/// on this screen — wins while it is set. Flow-local (Principle XXXII).
class ProfileAvatar extends StatelessWidget {
  const ProfileAvatar({
    super.key,
    required this.size,
    this.fallbackUrl,
    this.imageBytes,
  });

  final double size;
  final String? fallbackUrl;
  final Uint8List? imageBytes;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    // MasrafyAvatar paints its border OUTSIDE the size it is given, so the
    // photo is what is left after the 1px ring and the 3px edge on each side.
    const ring = 1.0;
    const edgeWidth = 3.0;
    final inner = size - 2 * (ring + edgeWidth);
    final edge = colors.bg.container;

    return Container(
      width: size,
      height: size,
      padding: const EdgeInsets.all(ring),
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: colors.primary.border,
      ),
      child: imageBytes != null
          ? MasrafyAvatar(
              size: inner,
              imageBytes: imageBytes,
              borderColor: edge,
              borderWidth: edgeWidth,
            )
          : MasrafyCustomerAvatar(
              size: inner,
              fallbackUrl: fallbackUrl,
              borderColor: edge,
              borderWidth: edgeWidth,
            ),
    );
  }
}
