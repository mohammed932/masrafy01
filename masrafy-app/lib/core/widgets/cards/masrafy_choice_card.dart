import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';

/// Tone of the short trailing chip ("15 banks").
enum MasrafyChoiceChipTone {
  /// Navy wash — a plain count (program list).
  neutral,

  /// Green wash — good news ("15 banks" accept this basis).
  positive,
}

/// Full-width, tap-to-select choice card — one option of a step whose PRIMARY
/// content is the choice itself (Fresh).
///
/// This is not a form field, so it is not an A36 case: A36 mandates the shared
/// bottom sheet for value selection inside a form, where a dropdown would
/// compete with the surrounding inputs. Here the list IS the screen.
///
/// Two shapes, picked by the content:
/// - with an [icon] / [iconAsset]: the "How do you prove your income?" card —
///   a 48px tinted icon tile, a 17/700 title with the chip at its end, and a
///   description under it. 22 radius.
/// - without one: the "Choose a program" row — title, chip, and a radio ring
///   at the end ([showRadio]). 18 radius.
///
/// Selection is the colour of the card: the plate turns Bank-blue-tinted, the
/// edge blue, the card lifts, the icon tile pops and the radio dot springs in.
/// A press sinks the card first. Disabled cards stay VISIBLE with
/// [disabledNote] saying why — a silently shortened list is indistinguishable
/// from a broken one.
///
/// Tokens only (Principle VIII / A18); logical insets only (Principle IV / A19).
class MasrafyChoiceCard extends StatelessWidget {
  const MasrafyChoiceCard({
    super.key,
    required this.title,
    required this.selected,
    required this.onTap,
    this.subtitle,
    this.iconAsset,
    this.icon,
    this.iconColor,
    this.trailingLabel,
    this.trailingTone = MasrafyChoiceChipTone.neutral,
    this.showRadio,
    this.enabled = true,
    this.disabledNote,
  });

  final String title;

  /// Plain language under the title. Optional — a program name has nothing to
  /// explain, an income basis does.
  final String? subtitle;

  /// PNG/JPG asset path, rendered at 48r. Takes precedence over [icon].
  final String? iconAsset;

  /// Line glyph, drawn Bank blue on a blue-tinted tile.
  final IconData? icon;

  /// A theme colour to draw [icon] and its tile in instead of Bank blue — two
  /// cards that mean different things can be told apart at a glance. Pass a
  /// token from `MasrafyColorTheme`, never a literal (A18).
  final Color? iconColor;

  /// Short trailing chip, e.g. "7 banks". Hidden while disabled — a count on an
  /// option nobody can pick is noise.
  final String? trailingLabel;
  final MasrafyChoiceChipTone trailingTone;

  /// Radio ring at the end. Defaults to on for the icon-less row shape.
  final bool? showRadio;

  final bool selected;
  final bool enabled;

  /// Why this option cannot be picked. Rendered in place of [subtitle].
  final String? disabledNote;

  final VoidCallback onTap;

  bool get _hasLeading => iconAsset != null || icon != null;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);

    final isSelected = selected && enabled;
    final radio = showRadio ?? !_hasLeading;
    final titleColor = enabled ? colors.text.heading : colors.text.disabled;
    final bodyColor = enabled ? colors.text.secondary : colors.text.disabled;
    final note = enabled ? subtitle : (disabledNote ?? subtitle);
    final radius = _hasLeading ? MasrafyFresh.radiusCard : MasrafyFresh.radiusTile;

    final chip = trailingLabel != null && enabled
        ? _CountChip(label: trailingLabel!, tone: trailingTone)
        : null;

    final titleText = Text(
      title,
      maxLines: 2,
      overflow: TextOverflow.ellipsis,
      style: (_hasLeading ? text.bodyLarge.copyWith(fontSize: 17.sp) : text.bodyLarge)
          .bold()
          .copyWith(color: titleColor, height: 1.3),
    );

    final Widget body;
    if (_hasLeading) {
      body = Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _Leading(
            iconAsset: iconAsset,
            icon: icon,
            color: iconColor,
            enabled: enabled,
            selected: isSelected,
          ),
          Gap(14.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    Expanded(child: titleText),
                    if (chip != null) ...[Gap(8.w), chip],
                    if (radio) ...[Gap(10.w), _Radio(selected: isSelected)],
                  ],
                ),
                if (note != null && note.isNotEmpty) ...[
                  Gap(6.h),
                  Text(
                    note,
                    maxLines: 4,
                    overflow: TextOverflow.ellipsis,
                    style: text.body.copyWith(
                      fontSize: 14.sp,
                      height: 1.5,
                      color: bodyColor,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      );
    } else {
      body = Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                titleText,
                if (note != null && note.isNotEmpty) ...[
                  Gap(4.h),
                  Text(
                    note,
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                    style: text.bodySmall.copyWith(color: bodyColor),
                  ),
                ],
              ],
            ),
          ),
          if (chip != null) ...[Gap(10.w), chip],
          if (radio) ...[Gap(12.w), _Radio(selected: isSelected)],
        ],
      );
    }

    return MasrafyPressable(
      onTap: enabled ? onTap : null,
      haptic: true,
      selected: isSelected,
      scale: 0.98,
      child: AnimatedContainer(
        duration: MasrafyFresh.medium,
        curve: MasrafyFresh.ease,
        constraints: BoxConstraints(minHeight: _hasLeading ? 0 : 64.h),
        padding: _hasLeading
            ? EdgeInsetsDirectional.all(18.r)
            : EdgeInsetsDirectional.fromSTEB(18.w, 12.h, 14.w, 12.h),
        decoration: enabled
            ? MasrafyFresh.card(colors, selected: isSelected, radius: radius)
            : BoxDecoration(
                color: colors.bg.containerDisabled,
                borderRadius: BorderRadius.circular(radius),
                border: Border.all(color: colors.border.secondary),
              ),
        child: body,
      ),
    );
  }
}

class _Leading extends StatelessWidget {
  const _Leading({
    required this.iconAsset,
    required this.icon,
    required this.color,
    required this.enabled,
    required this.selected,
  });

  final String? iconAsset;
  final IconData? icon;
  final Color? color;
  final bool enabled;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final asset = iconAsset;
    final hue = enabled ? (color ?? colors.primary.main) : colors.text.disabled;
    final tile = asset != null
        ? ClipRRect(
            borderRadius: BorderRadius.circular(15.r),
            child: Image.asset(
              asset,
              width: 48.r,
              height: 48.r,
              fit: BoxFit.contain,
              filterQuality: FilterQuality.medium,
            ),
          )
        : AnimatedContainer(
            duration: MasrafyFresh.medium,
            curve: MasrafyFresh.ease,
            width: 48.r,
            height: 48.r,
            decoration: BoxDecoration(
              color: MasrafyFresh.tint(hue, alpha: selected ? 0.2 : 0.14),
              borderRadius: BorderRadius.circular(15.r),
            ),
            child: Icon(icon, size: 24.r, color: hue),
          );

    // A small pop each time the card becomes the selected one.
    return TweenAnimationBuilder<double>(
      key: ValueKey(selected),
      tween: Tween<double>(begin: selected ? 0.86 : 1, end: 1),
      duration: MasrafyFresh.slow,
      curve: Curves.elasticOut,
      builder: (_, s, child) => Transform.scale(scale: s, child: child),
      child: tile,
    );
  }
}

class _CountChip extends StatelessWidget {
  const _CountChip({required this.label, required this.tone});

  final String label;
  final MasrafyChoiceChipTone tone;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final positive = tone == MasrafyChoiceChipTone.positive;
    final fg = positive ? colors.success.text : colors.text.label;
    return Container(
      padding: EdgeInsetsDirectional.symmetric(horizontal: 10.w, vertical: 5.h),
      decoration: BoxDecoration(
        color: positive
            ? MasrafyFresh.tint(colors.success.main, alpha: 0.12)
            : colors.fill.secondary,
        borderRadius: BorderRadius.circular(999.r),
      ),
      child: Text(
        label,
        maxLines: 1,
        style: text.caption.bold().copyWith(color: fg, height: 1.2),
      ),
    );
  }
}

/// 22px ring; the 10px Bank-blue dot springs in when selected.
class _Radio extends StatelessWidget {
  const _Radio({required this.selected});

  final bool selected;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return AnimatedContainer(
      duration: MasrafyFresh.fast,
      curve: MasrafyFresh.ease,
      width: 22.r,
      height: 22.r,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(
          color: selected
              ? colors.primary.main
              : colors.icon.main.withValues(alpha: 0.5),
          width: 2,
        ),
      ),
      child: AnimatedScale(
        scale: selected ? 1 : 0,
        duration: MasrafyFresh.medium,
        curve: MasrafyFresh.emphasized,
        child: Container(
          width: 10.r,
          height: 10.r,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: colors.primary.main,
          ),
        ),
      ),
    );
  }
}
