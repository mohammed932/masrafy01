import 'package:flutter/material.dart';

class MasrafyTextColors {
  const MasrafyTextColors({
    required this.primary,
    required this.secondary,
    required this.tertiary,
    required this.quaternary,
    required this.lightSolid,
    required this.heading,
    required this.label,
    required this.description,
    required this.disabled,
    required this.placeholder,
    required this.solid,
    required this.accentLabel,
  });

  final Color primary;
  final Color secondary;
  final Color tertiary;
  final Color quaternary;
  final Color lightSolid;
  final Color heading;
  final Color label;
  final Color description;
  final Color disabled;
  final Color placeholder;
  final Color solid;

  /// The brand-tinted eyebrow / caption over a figure ("RATE", "MONTHLY",
  /// "Requested"). Light keeps the muted azure it always had; dark lifts it to
  /// a soft periwinkle that reads on navy (≈ 6.8:1) — the border token these
  /// labels used to borrow is a near-black blue in dark (≈ 1.4:1).
  final Color accentLabel;

  // Light: alpha steps over Midnight Navy (#021331) instead of pure black.
  static const light = MasrafyTextColors(
    // Fresh: Navy #0F1B3D text, slate #5B6684 secondary, #36415F labels,
    // #6B7591 eyebrows, #7A839C placeholders.
    primary: Color(0xFF0F1B3D),
    secondary: Color(0xFF5B6684),
    tertiary: Color(0xFF6B7591),
    quaternary: Color(0x400F1B3D),
    lightSolid: Color(0xFFFFFFFF),
    heading: Color(0xFF0F1B3D),
    label: Color(0xFF36415F),
    description: Color(0xFF5B6684),
    disabled: Color(0x590F1B3D),
    placeholder: Color(0xFF7A839C),
    solid: Color(0xFFFFFFFF),
    accentLabel: Color(0xFF6B7591),
  );

  // Dark steps are a notch above the light ones' alphas: white on navy loses
  // more than navy on white, and 45% white sat just under 4.5:1.
  static const dark = MasrafyTextColors(
    primary: Color(0xFFEEF1F8),
    secondary: Color(0xFFA3ADC6),
    tertiary: Color(0xFF8A95B1),
    quaternary: Color(0x40FFFFFF),
    lightSolid: Color(0xFFFFFFFF),
    heading: Color(0xFFF3F5FA),
    label: Color(0xFFC6CDDE),
    description: Color(0xFFA3ADC6),
    disabled: Color(0x59FFFFFF),
    placeholder: Color(0xFF7D88A6),
    solid: Color(0xFF0B1020),
    accentLabel: Color(0xFF9AA6C4),
  );

  MasrafyTextColors lerp(MasrafyTextColors other, double t) {
    return MasrafyTextColors(
      primary: Color.lerp(primary, other.primary, t) ?? primary,
      secondary: Color.lerp(secondary, other.secondary, t) ?? secondary,
      tertiary: Color.lerp(tertiary, other.tertiary, t) ?? tertiary,
      quaternary: Color.lerp(quaternary, other.quaternary, t) ?? quaternary,
      lightSolid: Color.lerp(lightSolid, other.lightSolid, t) ?? lightSolid,
      heading: Color.lerp(heading, other.heading, t) ?? heading,
      label: Color.lerp(label, other.label, t) ?? label,
      description: Color.lerp(description, other.description, t) ?? description,
      disabled: Color.lerp(disabled, other.disabled, t) ?? disabled,
      placeholder: Color.lerp(placeholder, other.placeholder, t) ?? placeholder,
      solid: Color.lerp(solid, other.solid, t) ?? solid,
      accentLabel:
          Color.lerp(accentLabel, other.accentLabel, t) ?? accentLabel,
    );
  }
}

class MasrafyIconColors {
  const MasrafyIconColors({required this.main, required this.hover});

  final Color main;
  final Color hover;

  static const light = MasrafyIconColors(
    main: Color(0xFF5B6684),
    hover: Color(0xFF0F1B3D),
  );

  static const dark = MasrafyIconColors(
    main: Color(0xFFA3ADC6),
    hover: Color(0xFFEEF1F8),
  );

  MasrafyIconColors lerp(MasrafyIconColors other, double t) {
    return MasrafyIconColors(
      main: Color.lerp(main, other.main, t) ?? main,
      hover: Color.lerp(hover, other.hover, t) ?? hover,
    );
  }
}

class MasrafyBgColors {
  const MasrafyBgColors({
    required this.container,
    required this.elevated,
    required this.layout,
    required this.mask,
    required this.spotlight,
    required this.containerDisabled,
    required this.textActive,
    required this.textHover,
    required this.borderBg,
    required this.solid,
    required this.solidActive,
    required this.solidHover,
  });

  final Color container;
  final Color elevated;
  final Color layout;
  final Color mask;
  final Color spotlight;
  final Color containerDisabled;
  final Color textActive;
  final Color textHover;
  final Color borderBg;
  final Color solid;
  final Color solidActive;
  final Color solidHover;

  // Light: white containers on a Ghost White (Neutral #E7ECF6) layout.
  static const light = MasrafyBgColors(
    // Fresh "Mist" page, white cards.
    container: Color(0xFFFFFFFF),
    elevated: Color(0xFFFFFFFF),
    layout: Color(0xFFF5F7FB),
    mask: Color(0x590F1B3D),
    spotlight: Color(0xD90F1B3D),
    containerDisabled: Color(0x0D0F1B3D),
    textActive: Color(0x260F1B3D),
    textHover: Color(0x0F0F1B3D),
    borderBg: Color(0xFFFFFFFF),
    solid: Color(0xFF0F1B3D),
    solidActive: Color(0xF20F1B3D),
    solidHover: Color(0xBF0F1B3D),
  );

  // Dark: Midnight Navy surfaces (Neutral container, Dark layout, lifted
  // elevated).
  static const dark = MasrafyBgColors(
    // Calm, low-glare: deep navy page, raised navy cards.
    container: Color(0xFF141B2E),
    elevated: Color(0xFF1A2238),
    layout: Color(0xFF0B1020),
    mask: Color(0x99000000),
    spotlight: Color(0xFF1A2238),
    containerDisabled: Color(0x14FFFFFF),
    textActive: Color(0x2EFFFFFF),
    textHover: Color(0x1FFFFFFF),
    borderBg: Color(0xFF141B2E),
    solid: Color(0xF2FFFFFF),
    solidActive: Color(0xE5FFFFFF),
    solidHover: Color(0xFFFFFFFF),
  );

  MasrafyBgColors lerp(MasrafyBgColors other, double t) {
    return MasrafyBgColors(
      container: Color.lerp(container, other.container, t) ?? container,
      elevated: Color.lerp(elevated, other.elevated, t) ?? elevated,
      layout: Color.lerp(layout, other.layout, t) ?? layout,
      mask: Color.lerp(mask, other.mask, t) ?? mask,
      spotlight: Color.lerp(spotlight, other.spotlight, t) ?? spotlight,
      containerDisabled:
          Color.lerp(containerDisabled, other.containerDisabled, t) ??
              containerDisabled,
      textActive: Color.lerp(textActive, other.textActive, t) ?? textActive,
      textHover: Color.lerp(textHover, other.textHover, t) ?? textHover,
      borderBg: Color.lerp(borderBg, other.borderBg, t) ?? borderBg,
      solid: Color.lerp(solid, other.solid, t) ?? solid,
      solidActive: Color.lerp(solidActive, other.solidActive, t) ?? solidActive,
      solidHover: Color.lerp(solidHover, other.solidHover, t) ?? solidHover,
    );
  }
}

class MasrafyBorderColors {
  const MasrafyBorderColors({
    required this.main,
    required this.secondary,
    required this.split,
    required this.field,
  });

  final Color main;
  final Color secondary;
  final Color split;

  /// Outline of an **interactive form control** (text input, select, DOB, phone,
  /// search) — deliberately darker than [main].
  ///
  /// [main] is a divider/card tone: at `#D5DBEC` on the `#E7ECF6` layout it
  /// contrasts 1.17:1, which is invisible as the only thing carrying a
  /// transparent field's box, so a control needs its own tone to out-read the
  /// furniture around it.
  ///
  /// Softened for eye comfort: a full form of 3:1 outlines reads as a wall of
  /// hard boxes. This tone sits at ≈ 1.7:1 on the light layout (`#E7ECF6`),
  /// ≈ 2.0:1 on white containers and ≈ 1.7:1 over dark `#021331` — below the
  /// WCAG 1.4.11 3:1 bar for a control boundary, which is accepted here
  /// deliberately. Focus and error states (which DO carry meaning) keep their
  /// full-strength brand / danger colours, so the low-contrast tone only ever
  /// carries the resting outline.
  final Color field;

  // Light: indigo-tinted neutrals (Ghost White Neutral as the soft divider).
  static const light = MasrafyBorderColors(
    // Fresh "edge" #E3E8F2 — the hairline every card and field carries.
    main: Color(0xFFE3E8F2),
    secondary: Color(0xFFEDF0F6),
    split: Color(0x140F1B3D),
    field: Color(0xFFE3E8F2),
  );

  // Dark: navy-tinted dividers.
  static const dark = MasrafyBorderColors(
    main: Color(0xFF243050),
    secondary: Color(0xFF1C2640),
    split: Color(0x14FFFFFF),
    field: Color(0xFF2A3658),
  );

  MasrafyBorderColors lerp(MasrafyBorderColors other, double t) {
    return MasrafyBorderColors(
      main: Color.lerp(main, other.main, t) ?? main,
      secondary: Color.lerp(secondary, other.secondary, t) ?? secondary,
      split: Color.lerp(split, other.split, t) ?? split,
      field: Color.lerp(field, other.field, t) ?? field,
    );
  }
}

class MasrafyFillColors {
  const MasrafyFillColors({
    required this.main,
    required this.secondary,
    required this.tertiary,
    required this.quaternary,
    required this.content,
    required this.contentHover,
    required this.alter,
    required this.alterSolid,
    required this.handleBg,
  });

  final Color main;
  final Color secondary;
  final Color tertiary;
  final Color quaternary;
  final Color content;
  final Color contentHover;
  final Color alter;
  final Color alterSolid;
  final Color handleBg;

  static const light = MasrafyFillColors(
    main: Color(0x1F0F1B3D),
    secondary: Color(0x0F0F1B3D),
    tertiary: Color(0x0A0F1B3D),
    quaternary: Color(0x050F1B3D),
    content: Color(0x0F0F1B3D),
    contentHover: Color(0x1F0F1B3D),
    alter: Color(0x050F1B3D),
    alterSolid: Color(0xFFF5F7FB),
    handleBg: Color(0x380F1B3D),
  );

  static const dark = MasrafyFillColors(
    main: Color(0x2EFFFFFF),
    secondary: Color(0x1FFFFFFF),
    tertiary: Color(0x14FFFFFF),
    quaternary: Color(0x0AFFFFFF),
    content: Color(0x1FFFFFFF),
    contentHover: Color(0x2EFFFFFF),
    alter: Color(0x0AFFFFFF),
    alterSolid: Color(0xFF1A2238),
    handleBg: Color(0x40FFFFFF),
  );

  MasrafyFillColors lerp(MasrafyFillColors other, double t) {
    return MasrafyFillColors(
      main: Color.lerp(main, other.main, t) ?? main,
      secondary: Color.lerp(secondary, other.secondary, t) ?? secondary,
      tertiary: Color.lerp(tertiary, other.tertiary, t) ?? tertiary,
      quaternary: Color.lerp(quaternary, other.quaternary, t) ?? quaternary,
      content: Color.lerp(content, other.content, t) ?? content,
      contentHover: Color.lerp(contentHover, other.contentHover, t) ?? contentHover,
      alter: Color.lerp(alter, other.alter, t) ?? alter,
      alterSolid: Color.lerp(alterSolid, other.alterSolid, t) ?? alterSolid,
      handleBg: Color.lerp(handleBg, other.handleBg, t) ?? handleBg,
    );
  }
}
