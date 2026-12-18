import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';

/// The Fresh 44 × 44 "glass" header button — back, save (heart), the Home
/// shortcut to saved offers. White plate, 1px edge, 14 radius, one line icon.
///
/// [tinted] swaps the white plate for a soft wash of [color] with no edge: the
/// "saved" heart on a saved offer, where the plate itself says "on".
class MasrafySquareIconButton extends StatelessWidget {
  const MasrafySquareIconButton({
    super.key,
    required this.icon,
    required this.onTap,
    required this.semanticLabel,
    this.color,
    this.tinted = false,
    this.size,
  });

  /// Convenience for the back affordance: the arrow mirrors in RTL.
  const MasrafySquareIconButton.back({
    super.key,
    required this.onTap,
    required this.semanticLabel,
  })  : icon = Icons.arrow_back_rounded,
        color = null,
        tinted = false,
        size = null;

  final IconData icon;
  final VoidCallback? onTap;
  final String semanticLabel;

  /// Glyph colour; the heading navy when null.
  final Color? color;
  final bool tinted;
  final double? size;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final glyph = color ?? colors.text.heading;
    final side = size ?? MasrafyFresh.iconButton;

    return MasrafyPressable(
      onTap: onTap,
      scale: 0.92,
      semanticLabel: semanticLabel,
      child: AnimatedContainer(
        duration: MasrafyFresh.medium,
        curve: MasrafyFresh.ease,
        width: side,
        height: side,
        decoration: BoxDecoration(
          color: tinted
              ? MasrafyFresh.tint(glyph, alpha: 0.14)
              : colors.bg.container,
          borderRadius: BorderRadius.circular(MasrafyFresh.radiusIcon),
          border: tinted ? null : Border.all(color: colors.border.main),
          boxShadow: tinted ? null : MasrafyFresh.shadow(colors),
        ),
        child: Icon(icon, size: 21.r, color: glyph),
      ),
    );
  }
}
