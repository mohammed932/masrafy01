import 'package:flutter/material.dart';

class MasrafyBrandTone {
  const MasrafyBrandTone({
    required this.main,
    required this.bg,
    required this.bgHover,
    required this.border,
    required this.borderHover,
    required this.hover,
    required this.active,
    required this.text,
    required this.textHover,
    required this.textActive,
    this.outline,
  });

  final Color main;
  final Color bg;
  final Color bgHover;
  final Color border;
  final Color borderHover;
  final Color hover;
  final Color active;
  final Color text;
  final Color textHover;
  final Color textActive;
  final Color? outline;

  MasrafyBrandTone lerp(MasrafyBrandTone other, double t) {
    return MasrafyBrandTone(
      main: Color.lerp(main, other.main, t) ?? main,
      bg: Color.lerp(bg, other.bg, t) ?? bg,
      bgHover: Color.lerp(bgHover, other.bgHover, t) ?? bgHover,
      border: Color.lerp(border, other.border, t) ?? border,
      borderHover: Color.lerp(borderHover, other.borderHover, t) ?? borderHover,
      hover: Color.lerp(hover, other.hover, t) ?? hover,
      active: Color.lerp(active, other.active, t) ?? active,
      text: Color.lerp(text, other.text, t) ?? text,
      textHover: Color.lerp(textHover, other.textHover, t) ?? textHover,
      textActive: Color.lerp(textActive, other.textActive, t) ?? textActive,
      outline: Color.lerp(outline, other.outline, t),
    );
  }
}

class MasrafyLinkColors {
  const MasrafyLinkColors({
    required this.main,
    required this.hover,
    required this.active,
  });

  final Color main;
  final Color hover;
  final Color active;

  MasrafyLinkColors lerp(MasrafyLinkColors other, double t) {
    return MasrafyLinkColors(
      main: Color.lerp(main, other.main, t) ?? main,
      hover: Color.lerp(hover, other.hover, t) ?? hover,
      active: Color.lerp(active, other.active, t) ?? active,
    );
  }
}

class MasrafyControlColors {
  const MasrafyControlColors({
    required this.itemBgActive,
    required this.itemBgActiveDisabled,
    required this.itemBgActiveHover,
    required this.itemBgHover,
    required this.outline,
    required this.tmpOutline,
  });

  final Color itemBgActive;
  final Color itemBgActiveDisabled;
  final Color itemBgActiveHover;
  final Color itemBgHover;
  final Color outline;
  final Color tmpOutline;

  MasrafyControlColors lerp(MasrafyControlColors other, double t) {
    return MasrafyControlColors(
      itemBgActive: Color.lerp(itemBgActive, other.itemBgActive, t) ?? itemBgActive,
      itemBgActiveDisabled:
          Color.lerp(itemBgActiveDisabled, other.itemBgActiveDisabled, t) ??
              itemBgActiveDisabled,
      itemBgActiveHover:
          Color.lerp(itemBgActiveHover, other.itemBgActiveHover, t) ??
              itemBgActiveHover,
      itemBgHover: Color.lerp(itemBgHover, other.itemBgHover, t) ?? itemBgHover,
      outline: Color.lerp(outline, other.outline, t) ?? outline,
      tmpOutline: Color.lerp(tmpOutline, other.tmpOutline, t) ?? tmpOutline,
    );
  }
}

// ---------------------------------------------------------------------------
// Brand tones — the "Fresh" design system (Masrafy — Fresh.html, 2026-12-18):
//   Primary = Bank blue #2453FF — every action and every selected state.
//   Secondary = the same blue: Fresh has ONE action colour, so the old
//   azure → indigo pairs (gradient CTA, selected cards) collapse into it.
//   Success = Green #0B8457 (good news) · Warning = Orange #C2610C (cost,
//   pending) · Error = Red #E11D48 (saved, log out) · Info = Sky #0369A1.
// Dark mode ("calm, low-glare") lifts each hue to read on the deep navy page.
//
// Superseded — the Masrafy Figma "Mode 1" tokens:
//   Primary   = Figma Primary indigo   (Light #4D57A8 / Neutral #283382 /
//               Dark #1B2776; border = Support "Wisteria Blue" #8099CB).
//   Secondary = Figma Secondary blue   (Light #3990FF / Neutral #0082F8 /
//               Dark #005DB5; border = Support "Blue Ice" #A6CEFF).
// `main`/`text` = Neutral, `hover` = Light, `active` = Dark in light mode.
// Dark mode brightens (`main` = Light, `active` = Neutral) and mixes surface
// tints toward Midnight Navy (#021331). bg/bgHover tints + accent ramps are
// derived from the anchors by tint/shade interpolation.
// ---------------------------------------------------------------------------

const masrafyPrimaryLight = MasrafyBrandTone(
  main: Color(0xFF2453FF),
  bg: Color(0xFFEEF2FF),
  bgHover: Color(0xFFE0E7FF),
  border: Color(0xFFC9D5FF),
  borderHover: Color(0xFF8FA6FF),
  hover: Color(0xFF4A6FFF),
  active: Color(0xFF1A3FD9),
  text: Color(0xFF2453FF),
  textHover: Color(0xFF4A6FFF),
  textActive: Color(0xFF1A3FD9),
  outline: Color(0x1A2453FF),
);

const masrafyPrimaryDark = MasrafyBrandTone(
  main: Color(0xFF5B7CFF),
  bg: Color(0xFF18234A),
  bgHover: Color(0xFF1E2B58),
  border: Color(0xFF34489A),
  borderHover: Color(0xFF4A62C4),
  hover: Color(0xFF7D97FF),
  active: Color(0xFF4466F0),
  text: Color(0xFF8DA4FF),
  textHover: Color(0xFF7D97FF),
  textActive: Color(0xFF4466F0),
  outline: Color(0x265B7CFF),
);

const masrafySecondaryLight = MasrafyBrandTone(
  main: Color(0xFF2453FF),
  bg: Color(0xFFEEF2FF),
  bgHover: Color(0xFFE0E7FF),
  border: Color(0xFFC9D5FF),
  borderHover: Color(0xFF8FA6FF),
  hover: Color(0xFF4A6FFF),
  active: Color(0xFF1A3FD9),
  text: Color(0xFF2453FF),
  textHover: Color(0xFF4A6FFF),
  textActive: Color(0xFF1A3FD9),
  outline: Color(0x1A2453FF),
);

const masrafySecondaryDark = MasrafyBrandTone(
  main: Color(0xFF5B7CFF),
  bg: Color(0xFF18234A),
  bgHover: Color(0xFF1E2B58),
  border: Color(0xFF34489A),
  borderHover: Color(0xFF4A62C4),
  hover: Color(0xFF7D97FF),
  active: Color(0xFF4466F0),
  text: Color(0xFF8DA4FF),
  textHover: Color(0xFF7D97FF),
  textActive: Color(0xFF4466F0),
  outline: Color(0x265B7CFF),
);

const masrafySuccessLight = MasrafyBrandTone(
  main: Color(0xFF0B8457),
  bg: Color(0xFFEBF6F1),
  bgHover: Color(0xFFDCEFE6),
  border: Color(0xFFA9D7C3),
  borderHover: Color(0xFF4FA884),
  hover: Color(0xFF2E9A6E),
  active: Color(0xFF086B46),
  text: Color(0xFF0B8457),
  textHover: Color(0xFF2E9A6E),
  textActive: Color(0xFF086B46),
  outline: Color(0x1A0B8457),
);

const masrafySuccessDark = MasrafyBrandTone(
  main: Color(0xFF34C38F),
  bg: Color(0xFF0E2A22),
  bgHover: Color(0xFF123429),
  border: Color(0xFF1D5443),
  borderHover: Color(0xFF267058),
  hover: Color(0xFF5ED3A7),
  active: Color(0xFF22A576),
  text: Color(0xFF5ED3A7),
  textHover: Color(0xFF7FDDB9),
  textActive: Color(0xFF34C38F),
  outline: Color(0x2634C38F),
);

const masrafyWarningLight = MasrafyBrandTone(
  main: Color(0xFFC2610C),
  bg: Color(0xFFFBF1E8),
  bgHover: Color(0xFFF7E4D3),
  border: Color(0xFFEBC29F),
  borderHover: Color(0xFFD9904F),
  hover: Color(0xFFD27A2E),
  active: Color(0xFFA04F08),
  text: Color(0xFFC2610C),
  textHover: Color(0xFFD27A2E),
  textActive: Color(0xFFA04F08),
  outline: Color(0x1AC2610C),
);

const masrafyWarningDark = MasrafyBrandTone(
  main: Color(0xFFF0A050),
  bg: Color(0xFF2E2010),
  bgHover: Color(0xFF3A2914),
  border: Color(0xFF5E4120),
  borderHover: Color(0xFF80592A),
  hover: Color(0xFFF4B673),
  active: Color(0xFFD88838),
  text: Color(0xFFF4B673),
  textHover: Color(0xFFF7C892),
  textActive: Color(0xFFF0A050),
  outline: Color(0x26F0A050),
);

// Info — the Fresh support/sky tone (#0369A1): the "Ask Masrafy anything"
// card, the mortgage tile, neutral notes.
const masrafyInfoLight = MasrafyBrandTone(
  main: Color(0xFF0369A1),
  bg: Color(0xFFE6F0F6),
  bgHover: Color(0xFFD5E6F0),
  border: Color(0xFF9CC3DA),
  borderHover: Color(0xFF4A93BF),
  hover: Color(0xFF2B85B8),
  active: Color(0xFF025683),
  text: Color(0xFF0369A1),
  textHover: Color(0xFF2B85B8),
  textActive: Color(0xFF025683),
  outline: Color(0x1A0369A1),
);

const masrafyInfoDark = MasrafyBrandTone(
  main: Color(0xFF48A9E0),
  bg: Color(0xFF0F2638),
  bgHover: Color(0xFF143045),
  border: Color(0xFF1F4A66),
  borderHover: Color(0xFF2A6688),
  hover: Color(0xFF6DBBE7),
  active: Color(0xFF2E92CC),
  text: Color(0xFF6DBBE7),
  textHover: Color(0xFF8DCAED),
  textActive: Color(0xFF48A9E0),
  outline: Color(0x2648A9E0),
);

const masrafyErrorLight = MasrafyBrandTone(
  main: Color(0xFFE11D48),
  bg: Color(0xFFFDEBEF),
  bgHover: Color(0xFFFBDBE2),
  border: Color(0xFFF4A6B7),
  borderHover: Color(0xFFEA5A7B),
  hover: Color(0xFFE8486C),
  active: Color(0xFFBE123C),
  text: Color(0xFFE11D48),
  textHover: Color(0xFFE8486C),
  textActive: Color(0xFFBE123C),
  outline: Color(0x1AE11D48),
);

const masrafyErrorDark = MasrafyBrandTone(
  main: Color(0xFFFB6F8A),
  bg: Color(0xFF2E1219),
  bgHover: Color(0xFF3A1720),
  border: Color(0xFF5E2333),
  borderHover: Color(0xFF803046),
  hover: Color(0xFFFC8CA2),
  active: Color(0xFFE84D6C),
  text: Color(0xFFFC8CA2),
  textHover: Color(0xFFFDA8B8),
  textActive: Color(0xFFFB6F8A),
  outline: Color(0x26FB6F8A),
);

// Links follow the Secondary blue triplet.
const masrafyLinkLight = MasrafyLinkColors(
  main: Color(0xFF2453FF),
  hover: Color(0xFF4A6FFF),
  active: Color(0xFF1A3FD9),
);

const masrafyLinkDark = MasrafyLinkColors(
  main: Color(0xFF8DA4FF),
  hover: Color(0xFFA9BAFF),
  active: Color(0xFF5B7CFF),
);

// Controls (checkbox / radio / toggle) take the Primary indigo selection bg.
const masrafyControlLight = MasrafyControlColors(
  itemBgActive: Color(0xFFEEF2FF),
  itemBgActiveDisabled: Color(0x260F1B3D),
  itemBgActiveHover: Color(0xFFE0E7FF),
  itemBgHover: Color(0x0A0F1B3D),
  outline: Color(0x1A2453FF),
  tmpOutline: Color(0x050F1B3D),
);

const masrafyControlDark = MasrafyControlColors(
  itemBgActive: Color(0xFF18234A),
  itemBgActiveDisabled: Color(0x2EFFFFFF),
  itemBgActiveHover: Color(0xFF1E2B58),
  itemBgHover: Color(0x14FFFFFF),
  outline: Color(0x265B7CFF),
  tmpOutline: Color(0x0AFFFFFF),
);

// ---------------------------------------------------------------------------
// Dashboard — medal, crown, chart tokens
// NOT from Figma "Mode 1" (no data-viz tokens supplied). Retained from the
// pilot100 baseline; revisit when a Masrafy data-viz palette is defined.
// ---------------------------------------------------------------------------

class MasrafyMedalColors {
  const MasrafyMedalColors({
    required this.gold,
    required this.silver,
    required this.bronze,
  });

  final Color gold;
  final Color silver;
  final Color bronze;

  MasrafyMedalColors lerp(MasrafyMedalColors other, double t) {
    return MasrafyMedalColors(
      gold: Color.lerp(gold, other.gold, t) ?? gold,
      silver: Color.lerp(silver, other.silver, t) ?? silver,
      bronze: Color.lerp(bronze, other.bronze, t) ?? bronze,
    );
  }
}

class MasrafyCrownColors {
  const MasrafyCrownColors({required this.fill, required this.stroke});

  final Color fill;
  final Color stroke;

  MasrafyCrownColors lerp(MasrafyCrownColors other, double t) {
    return MasrafyCrownColors(
      fill: Color.lerp(fill, other.fill, t) ?? fill,
      stroke: Color.lerp(stroke, other.stroke, t) ?? stroke,
    );
  }
}

class MasrafyChartColors {
  const MasrafyChartColors({
    required this.userLine,
    required this.averageLine,
    required this.userFill,
    required this.averageFill,
    required this.subjectRings,
    required this.indicator,
  });

  final Color userLine;
  final Color averageLine;
  final Color userFill;
  final Color averageFill;

  /// Brand-locked data-viz palette used by multi-ring radial charts.
  /// Order = innermost → outermost. NOT from Figma "Mode 1".
  final List<Color> subjectRings;

  /// Dark neutral dot used as the chart's focus indicator. Stays the
  /// same across modes since it sits on a white tooltip in both.
  final Color indicator;

  MasrafyChartColors lerp(MasrafyChartColors other, double t) {
    return MasrafyChartColors(
      userLine: Color.lerp(userLine, other.userLine, t) ?? userLine,
      averageLine:
          Color.lerp(averageLine, other.averageLine, t) ?? averageLine,
      userFill: Color.lerp(userFill, other.userFill, t) ?? userFill,
      averageFill:
          Color.lerp(averageFill, other.averageFill, t) ?? averageFill,
      // Ring palette is identity-mapped; lerp would muddy the brand
      // hues, so we snap to `other` past the half-way point.
      subjectRings: t < 0.5 ? subjectRings : other.subjectRings,
      indicator: Color.lerp(indicator, other.indicator, t) ?? indicator,
    );
  }
}

const masrafyMedalLight = MasrafyMedalColors(
  gold: Color(0xFFFFB700),
  silver: Color(0xFFA8B2BD),
  bronze: Color(0xFFC47035),
);

const masrafyMedalDark = MasrafyMedalColors(
  gold: Color(0xFFFFB700),
  silver: Color(0xFFA8B2BD),
  bronze: Color(0xFFC47035),
);

const masrafyCrownLight = MasrafyCrownColors(
  fill: Color(0xFFFFB700),
  stroke: Color(0xFFD48806),
);

const masrafyCrownDark = MasrafyCrownColors(
  fill: Color(0xFFFFB700),
  stroke: Color(0xFFD48806),
);

// Multi-ring data-viz palette. NOT from Figma "Mode 1"; brand-locked so the
// same hues read identically across light + dark modes.
const _masrafyChartSubjectRings = <Color>[
  Color(0xFF9E49F9),
  Color(0xFF47D3A2),
  Color(0xFFFFB743),
  Color(0xFFFF3F5F),
];

const _masrafyChartIndicator = Color(0xFF2D2D2D);

const masrafyChartLight = MasrafyChartColors(
  userLine: Color(0xFF2453FF),
  averageLine: Color(0xFFC2610C),
  userFill: Color(0x332453FF),
  averageFill: Color(0x33C2610C),
  subjectRings: _masrafyChartSubjectRings,
  indicator: _masrafyChartIndicator,
);

const masrafyChartDark = MasrafyChartColors(
  userLine: Color(0xFF5B7CFF),
  averageLine: Color(0xFFF0A050),
  userFill: Color(0x225B7CFF),
  averageFill: Color(0x22F0A050),
  subjectRings: _masrafyChartSubjectRings,
  indicator: _masrafyChartIndicator,
);

/// The splash's own colours (Masrafy — Fresh › Splash screen; the Lottie
/// `resources/animations/masrafy_splash.json` paints the rest). Brand-locked:
/// the same in light and dark, so they are constants, not theme tokens that
/// flip.
abstract final class MasrafySplashColors {
  /// The splash ground — also the native launch screen's colour
  /// (iOS LaunchScreen.storyboard, Android `splash_background`), so the
  /// hand-off from the OS splash to the app's is seamless.
  static const ground = Color(0xFF1B2A9C);

  /// The tagline at the foot of the splash.
  static const tagline = Color(0xFFC7D6FF);
}
