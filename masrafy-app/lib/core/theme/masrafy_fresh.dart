import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';

/// Shape, spacing, surface and motion tokens of the "Fresh" design system
/// (Masrafy — Fresh.html). Colours live in [MasrafyColorTheme]; this is the
/// rest of the system, in one place, so a screen never re-types a radius or a
/// duration.
///
/// - Radius: 14 icons · 16 fields · 22 cards · 30 sheets (18 the CTA).
/// - Spacing: 24 screen edge · 12–16 between cards.
/// - Surface: a white "glass" card — 1px edge + a barely-there navy lift.
/// - Motion: one easing family, three durations; everything that moves uses
///   them, and nothing moves when the platform asks for reduced motion.
abstract final class MasrafyFresh {
  // ── Radius ────────────────────────────────────────────────────────────────
  static double get radiusIcon => 14.r;
  static double get radiusField => 16.r;
  static double get radiusCta => 18.r;
  static double get radiusTile => 18.r;
  static double get radiusCard => 22.r;
  static double get radiusSheet => 30.r;

  // ── Spacing ───────────────────────────────────────────────────────────────
  static double get screenEdge => 24.w;
  static double get cardGap => 12.h;

  // ── Sizes ─────────────────────────────────────────────────────────────────
  /// Square tap target of a header button (back, save) and of an icon tile.
  static double get iconButton => 44.r;
  static double get ctaHeight => 56.h;

  // ── Surface ───────────────────────────────────────────────────────────────
  /// The "glass" card: white plate, 1px edge, soft navy lift. [selected]
  /// swaps to the blue-tinted plate with a blue edge — selection is the
  /// colour of the card, never just a tick.
  static BoxDecoration card(
    MasrafyColorTheme colors, {
    bool selected = false,
    double? radius,
    Color? color,
    Color? borderColor,
  }) {
    return BoxDecoration(
      color: color ?? (selected ? colors.primary.bg : colors.bg.container),
      borderRadius: BorderRadius.circular(radius ?? radiusCard),
      border: Border.all(
        color: borderColor ??
            (selected ? colors.primary.main : colors.border.main),
      ),
      boxShadow: shadow(colors, lifted: selected),
    );
  }

  /// `0 1px 3px rgba(15,27,61,.05)` at rest; [lifted] adds a blue-tinted glow
  /// so a selected card reads as rising, not only tinting.
  static List<BoxShadow> shadow(
    MasrafyColorTheme colors, {
    bool lifted = false,
  }) {
    final isDark = colors.brightness == Brightness.dark;
    return [
      BoxShadow(
        color: (isDark ? Colors.black : colors.text.heading)
            .withValues(alpha: isDark ? 0.25 : 0.05),
        blurRadius: 3,
        offset: const Offset(0, 1),
      ),
      if (lifted)
        BoxShadow(
          color: colors.primary.main.withValues(alpha: isDark ? 0.22 : 0.12),
          blurRadius: 18,
          offset: const Offset(0, 6),
        ),
    ];
  }

  /// A tinted square that holds a line icon: the hue at 14–16% behind the
  /// glyph in the full hue.
  static Color tint(Color hue, {double alpha = 0.15}) =>
      hue.withValues(alpha: alpha);

  // ── Motion ────────────────────────────────────────────────────────────────
  /// Press feedback, check marks, chips.
  static const Duration fast = Duration(milliseconds: 160);

  /// Selection fills, borders, step progress.
  static const Duration medium = Duration(milliseconds: 260);

  /// Entrances, count-ups, bars that grow.
  static const Duration slow = Duration(milliseconds: 520);

  static const Curve ease = Curves.easeOutCubic;
  static const Curve emphasized = Curves.easeOutBack;

  /// True when the platform asks for reduced motion — entrances and count-ups
  /// then land on their final frame at once.
  static bool reduceMotion(BuildContext context) =>
      MediaQuery.maybeDisableAnimationsOf(context) ?? false;
}
