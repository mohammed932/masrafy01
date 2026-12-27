import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:app/core/theme/typography/masrafy_typography_tokens.dart';

export 'package:app/core/theme/typography/masrafy_typography_tokens.dart';

class MasrafyTextTheme extends ThemeExtension<MasrafyTextTheme> {
  const MasrafyTextTheme({
    required this.fontFamily,
    required this.fontSize,
    required this.lineHeight,
    required this.fontWeight,
  });

  final MasrafyFontFamily fontFamily;
  final MasrafyFontSizes fontSize;
  final MasrafyLineHeights lineHeight;
  final MasrafyFontWeights fontWeight;

  static const standard = MasrafyTextTheme(
    fontFamily: MasrafyFontFamily.standard,
    fontSize: MasrafyFontSizes.standard,
    lineHeight: MasrafyLineHeights.standard,
    fontWeight: MasrafyFontWeights.standard,
  );

  static const compact = MasrafyTextTheme(
    fontFamily: MasrafyFontFamily.standard,
    fontSize: MasrafyFontSizes.compact,
    lineHeight: MasrafyLineHeights.compact,
    fontWeight: MasrafyFontWeights.standard,
  );

  static MasrafyTextTheme of(BuildContext context) =>
      Theme.of(context).extension<MasrafyTextTheme>() ?? standard;

  TextStyle _style({
    required double size,
    required double height,
    required FontWeight weight,
    String? family,
    double? tracking,
  }) {
    return TextStyle(
      fontFamily: family ?? fontFamily.main,
      fontFamilyFallback: fontFamily.fallback,
      fontSize: size.sp,
      height: height / size,
      fontWeight: weight,
      // Tracking is given in em, as the design system states it, and turned
      // into logical pixels at the size it applies to.
      letterSpacing: tracking == null ? null : tracking * size.sp,
    );
  }

  /// Screen title — "Title 30 / 800" of the Fresh design system: the one big
  /// line a screen opens with (Home, Saved offers, Account, a wizard step).
  TextStyle get display => _style(
        size: fontSize.heading2,
        height: lineHeight.heading2,
        weight: FontWeight.w800,
        tracking: -0.02,
      );

  /// Uppercase eyebrow / section label — "Label 12 / 700", tracked 0.1em.
  TextStyle get eyebrow => _style(
        size: fontSize.sm,
        height: lineHeight.sm,
        weight: FontWeight.w700,
        tracking: 0.1,
      );

  TextStyle get heading1 => _style(
        size: fontSize.heading1,
        height: lineHeight.heading1,
        weight: FontWeight.w800,
        tracking: -0.02,
      );
  TextStyle get heading2 => _style(
        size: fontSize.heading2,
        height: lineHeight.heading2,
        weight: FontWeight.w800,
        tracking: -0.02,
      );
  TextStyle get heading3 => _style(
        size: fontSize.heading3,
        height: lineHeight.heading3,
        weight: FontWeight.w800,
        tracking: -0.01,
      );
  TextStyle get heading4 => _style(
        size: fontSize.heading4,
        height: lineHeight.heading4,
        weight: fontWeight.strong,
      );
  TextStyle get heading5 => _style(
        size: fontSize.heading5,
        height: lineHeight.heading5,
        weight: fontWeight.strong,
      );

  TextStyle get body => _style(
        size: fontSize.base,
        height: lineHeight.base,
        weight: fontWeight.normal,
      );
  TextStyle get bodyLarge => _style(
        size: fontSize.lg,
        height: lineHeight.lg,
        weight: fontWeight.normal,
      );
  TextStyle get bodySmall => _style(
        size: fontSize.sm,
        height: lineHeight.sm,
        weight: fontWeight.normal,
      );
  TextStyle get bodyXLarge => _style(
        size: fontSize.xl,
        height: lineHeight.lg,
        weight: fontWeight.normal,
      );

  TextStyle get caption => _style(
        size: fontSize.sm,
        height: lineHeight.sm,
        weight: fontWeight.normal,
      );
  TextStyle get code => _style(
        size: fontSize.base,
        height: lineHeight.base,
        weight: fontWeight.normal,
        family: fontFamily.code,
      );

  @override
  MasrafyTextTheme copyWith({
    MasrafyFontFamily? fontFamily,
    MasrafyFontSizes? fontSize,
    MasrafyLineHeights? lineHeight,
    MasrafyFontWeights? fontWeight,
  }) {
    return MasrafyTextTheme(
      fontFamily: fontFamily ?? this.fontFamily,
      fontSize: fontSize ?? this.fontSize,
      lineHeight: lineHeight ?? this.lineHeight,
      fontWeight: fontWeight ?? this.fontWeight,
    );
  }

  @override
  MasrafyTextTheme lerp(ThemeExtension<MasrafyTextTheme>? other, double t) {
    if (other is! MasrafyTextTheme) return this;
    return t < 0.5 ? this : other;
  }
}

extension TextStyleWeightX on TextStyle {
  TextStyle extraBold() => copyWith(fontWeight: FontWeight.w800);
  TextStyle bold() => copyWith(fontWeight: FontWeight.w700);
  TextStyle semiBold() => copyWith(fontWeight: FontWeight.w600);
  TextStyle medium() => copyWith(fontWeight: FontWeight.w500);
  TextStyle regular() => copyWith(fontWeight: FontWeight.w400);
}
