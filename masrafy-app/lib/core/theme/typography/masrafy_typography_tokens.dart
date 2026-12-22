import 'package:flutter/material.dart';

class MasrafyFontFamily {
  const MasrafyFontFamily({
    required this.main,
    required this.code,
    this.fallback = const [],
  });

  final String main;
  final String code;

  /// Faces tried, in order, for a glyph [main] does not carry.
  final List<String> fallback;

  /// The bundled Latin face of the "Fresh" design system (pubspec `fonts:`,
  /// SIL OFL 1.1 — resources/fonts/manrope/OFL.txt). Arabic inside an English
  /// screen — a bank's Arabic name, say — falls back to [arabicFace] instead of
  /// the platform's Arabic face.
  static const latinFace = 'Manrope';

  static const standard = MasrafyFontFamily(
    main: latinFace,
    code: 'Courier Prime',
    fallback: [arabicFace],
  );

  /// The bundled Arabic face (pubspec `fonts:`, SIL OFL 1.1 —
  /// resources/fonts/cairo/OFL.txt). Cairo carries its own Latin glyphs, so
  /// digits, "EGP" and bank codes inside an Arabic line share its weight and
  /// baseline instead of mixing two faces.
  static const arabicFace = 'Cairo';

  /// Arabic UI. Before this the Arabic text had no font of its own and iOS
  /// drew it in Geeza Pro: uneven strokes, cramped joins at body sizes.
  static const arabic = MasrafyFontFamily(
    main: arabicFace,
    code: 'Courier Prime',
  );

  static MasrafyFontFamily forLanguage(String languageCode) =>
      languageCode == 'ar' ? arabic : standard;
}

class MasrafyFontSizes {
  const MasrafyFontSizes({
    required this.base,
    required this.lg,
    required this.sm,
    required this.xl,
    required this.heading1,
    required this.heading2,
    required this.heading3,
    required this.heading4,
    required this.heading5,
    required this.icon,
  });

  final double base;
  final double lg;
  final double sm;
  final double xl;
  final double heading1;
  final double heading2;
  final double heading3;
  final double heading4;
  final double heading5;
  final double icon;

  static const standard = MasrafyFontSizes(
    base: 14,
    lg: 16,
    sm: 12,
    xl: 20,
    heading1: 38,
    heading2: 30,
    heading3: 24,
    heading4: 20,
    heading5: 16,
    icon: 12,
  );

  static const compact = MasrafyFontSizes(
    base: 12,
    lg: 14,
    sm: 10,
    xl: 16,
    heading1: 32,
    heading2: 26,
    heading3: 20,
    heading4: 16,
    heading5: 14,
    icon: 12,
  );
}

class MasrafyLineHeights {
  const MasrafyLineHeights({
    required this.base,
    required this.lg,
    required this.sm,
    required this.heading1,
    required this.heading2,
    required this.heading3,
    required this.heading4,
    required this.heading5,
  });

  final double base;
  final double lg;
  final double sm;
  final double heading1;
  final double heading2;
  final double heading3;
  final double heading4;
  final double heading5;

  static const standard = MasrafyLineHeights(
    base: 22,
    lg: 24,
    sm: 20,
    heading1: 46,
    heading2: 38,
    heading3: 32,
    heading4: 28,
    heading5: 24,
  );

  static const compact = MasrafyLineHeights(
    base: 20,
    lg: 22,
    sm: 18,
    heading1: 40,
    heading2: 34,
    heading3: 28,
    heading4: 24,
    heading5: 22,
  );
}

class MasrafyFontWeights {
  const MasrafyFontWeights({required this.normal, required this.strong});

  final FontWeight normal;
  final FontWeight strong;

  /// Fresh: body reads at 500 ("Body 16 / 500 — easy reading"), headings at
  /// 700. Manrope at 400 is too thin for body copy on the light Mist page.
  static const standard = MasrafyFontWeights(
    normal: FontWeight.w500,
    strong: FontWeight.w700,
  );
}
