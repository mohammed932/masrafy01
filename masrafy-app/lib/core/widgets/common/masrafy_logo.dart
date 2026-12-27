import 'package:flutter/material.dart';

import 'package:app/core/utils/masrafy_assets.dart';

/// The Masrafy mark: the app-icon artwork (blue gradient tile, eye + spark)
/// clipped to a rounded square of [size]. The one brand mark in the app —
/// home and sign-in headers, splash, success screens. The tile carries its
/// own background, so it reads the same in light and dark. Decorative to
/// screen readers: the brand name is the text beside it.
class MasrafyLogo extends StatelessWidget {
  const MasrafyLogo({super.key, required this.size});

  /// Edge length of the square tile (pass a ScreenUtil value, e.g. `40.r`).
  final double size;

  @override
  Widget build(BuildContext context) {
    final dpr = MediaQuery.devicePixelRatioOf(context);
    return ExcludeSemantics(
      child: ClipRRect(
        borderRadius: BorderRadius.circular(size * 0.32),
        child: Image.asset(
          MasrafyAssets.masrafyLogo,
          width: size,
          height: size,
          fit: BoxFit.cover,
          cacheWidth: (size * dpr).round(),
          filterQuality: FilterQuality.medium,
        ),
      ),
    );
  }
}
