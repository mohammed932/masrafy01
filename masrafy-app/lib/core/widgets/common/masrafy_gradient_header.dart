import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';
import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/buttons/masrafy_square_icon_button.dart';

/// The screen header of the "Fresh" design system — kept under its historical
/// name because every hero call site (home, the two wizards, offers, auth)
/// already hosts it through [MasrafySliverGradientHeaderDelegate].
///
/// It used to be a navy → indigo → azure gradient with white text. Fresh is a
/// flat Mist page: a 44px glass back button top-start (with an optional
/// "Step 1 of 4" [stepLabel] or an [action] top-end), then a 28/800 navy title,
/// a slate subtitle and the optional [bottom] (the wizards' segmented
/// progress). No gradient, no white text, no sheet pulled over it.
///
/// [collapseProgress] drives the collapse when hosted in the sliver delegate:
/// 0 = expanded, 1 = a compact toolbar whose title sits centred on the back
/// button's row (A35 — the title scales down via FittedBox, never ellipsizes).
/// As it collapses, a hairline + soft shadow fade in under the bar, so content
/// scrolling beneath a flat header still has an edge to pass under.
/// [heightInPixels], when set, is the painted height verbatim (already
/// `.h`-scaled by the delegate).
class MasrafyGradientHeader extends StatelessWidget {
  const MasrafyGradientHeader({
    super.key,
    required this.title,
    required this.subtitle,
    this.height = 282,
    this.onBack,
    this.action,
    this.stepLabel,
    this.badge,
    this.bottom,
    this.collapseProgress = 0,
    this.heightInPixels,
  });

  final String title;
  final String subtitle;
  final double height;
  final VoidCallback? onBack;

  /// Optional trailing affordance top-end, centred in the back button's row
  /// and pinned across the collapse (e.g. the offer-details save heart).
  final Widget? action;

  /// "Step 1 of 4" — shown top-end when there is no [action].
  final String? stepLabel;

  /// Optional tile above the title (the reset-password lock): part of the
  /// expanded block, so it rises and fades with the title on collapse. Its
  /// height must be folded into the expanded height via
  /// `expandedHeightFor(badgeHeight:)`.
  final Widget? badge;
  final Widget? bottom;
  final double collapseProgress;
  final double? heightInPixels;

  /// Content-sized expanded height (logical px) for this header, so callers
  /// never hardcode a fixed height that clips a long title / subtitle /
  /// [bottom] bar (Principle XXXIII, A35). Measures the title ([_titleStyle],
  /// up to 3 lines) + subtitle ([_subtitleStyle]) with a [TextPainter] at the
  /// real available width, mirroring the layout `build` uses:
  /// `top + titleH + 6 + subH + bottomExtent + bottomPad`. [bottomExtent] is
  /// the height of the optional [bottom] widget INCLUDING its leading
  /// `Gap(18)`. Result is floored at [minHeight] — which, for a flat header,
  /// only ever ADDS empty Mist above the title, so callers keep it small.
  static double expandedHeightFor(
    BuildContext context, {
    required String title,
    required String subtitle,
    bool hasBack = false,
    double bottomExtent = 0,
    double badgeHeight = 0,
    double minHeight = 0,
  }) {
    final size = MediaQuery.sizeOf(context);
    final topPadding = MediaQuery.viewPaddingOf(context).top;
    final textScaler = MediaQuery.textScalerOf(context);
    final dir = Directionality.of(context);

    // Callers that collapse the hero as the keyboard rises re-read this EVERY
    // keyboard frame, per mounted screen, and each miss costs two
    // TextPainter.layout() passes. Every input is captured in the key, so a hit
    // is exact, never stale. `size` covers both the measuring width and the
    // screenutil scale behind the `.h`/`.w` terms below.
    final key = (
      title,
      subtitle,
      size,
      topPadding,
      textScaler,
      dir,
      hasBack,
      bottomExtent,
      badgeHeight,
      minHeight,
    );
    final cached = _expandedHeightCache[key];
    if (cached != null) return cached;

    final text = MasrafyTextTheme.of(context);
    final maxWidth = size.width - 48.w; // 24.w each side

    final ambient = DefaultTextStyle.of(context).style;

    double measure(String value, TextStyle style) {
      // Measure what the [Text] draws: the ambient DefaultTextStyle merged
      // under [style] (the theme's body letter-spacing rides in there) and
      // the real text scaler. Without them a subtitle that wraps on screen
      // measured one line short, and the header came up a line too low —
      // the title riding into the back button's row.
      final painter = TextPainter(
        text: TextSpan(text: value, style: ambient.merge(style)),
        textDirection: dir,
        textScaler: textScaler,
        maxLines: 3,
      )..layout(maxWidth: maxWidth);
      return painter.height;
    }

    final titleH = measure(title, _titleStyle(text));
    final subH = subtitle.isEmpty ? 0.0 : 6.h + measure(subtitle, _subtitleStyle(text));
    // When there's a back button, reserve its toolbar band PLUS the gap the
    // design puts under it, so the bottom-aligned title never rides into it.
    final top = topPadding + (hasBack ? _bandTop + kToolbarHeight + 12.h : 20.h);
    final badgeH = badgeHeight > 0 ? badgeHeight + _badgeGap : 0.0;
    final content = top + badgeH + titleH + subH + bottomExtent + _bottomPad;
    final result = content < minHeight ? minHeight : content;

    // Bounded: a rotation / split-screen resize or a locale switch strands the
    // old entries, so drop the lot rather than grow without limit. The working
    // set is one entry per visible header.
    if (_expandedHeightCache.length >= _kExpandedHeightCacheMax) {
      _expandedHeightCache.clear();
    }
    _expandedHeightCache[key] = result;
    return result;
  }

  static const int _kExpandedHeightCacheMax = 48;

  static final Map<
      (String, String, Size, double, TextScaler, TextDirection, bool, double,
          double, double),
      double> _expandedHeightCache = {};

  /// Space above the toolbar band, under the status bar.
  static double get _bandTop => 6.h;

  /// Space under the last line (subtitle or [bottom]).
  static double get _bottomPad => 18.h;

  /// Space between the [badge] tile and the title.
  static double get _badgeGap => 20.h;

  static TextStyle _titleStyle(MasrafyTextTheme text) =>
      text.display.copyWith(fontSize: 28.sp, height: 1.15);

  static TextStyle _subtitleStyle(MasrafyTextTheme text) =>
      text.body.copyWith(fontSize: 15.sp, height: 1.45);

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final topInset = MediaQuery.viewPaddingOf(context).top;

    // Crossfade between the expanded block (big title + subtitle + bottom) and
    // a compact toolbar title centred on the back-button row. The fades
    // overlap (0.45..0.56) so there is no blank frame mid-scroll.
    final t = collapseProgress;
    final expandedOpacity = (1 - t * 1.8).clamp(0.0, 1.0);
    final collapsedOpacity = ((t - 0.45) / 0.55).clamp(0.0, 1.0);
    final collapsedTitleStyle =
        text.heading5.extraBold().copyWith(color: colors.text.heading);
    final trailing = action ??
        (stepLabel == null
            ? null
            : Text(
                stepLabel!,
                style: text.caption.semiBold().copyWith(
                      fontSize: 13.sp,
                      color: colors.text.secondary,
                      letterSpacing: 0.26,
                    ),
              ));

    Widget band(Widget child, AlignmentGeometry alignment) => Align(
          alignment: AlignmentDirectional.topStart,
          child: Padding(
            padding: EdgeInsetsDirectional.only(top: topInset + _bandTop),
            child: SizedBox(
              height: kToolbarHeight,
              child: Align(alignment: alignment, child: child),
            ),
          ),
        );

    final expanded =
        // Unbounded max height, NOT an Align: the block keeps its natural
        // size as the header shrinks, sliding up out of the box to be
        // clipped by the delegate's ClipRect ("title rises and fades").
        // A bounded box would report a RenderFlex overflow for the whole
        // window between "box shorter than content" and "opacity hits 0".
        OverflowBox(
          alignment: AlignmentDirectional.bottomStart,
          minHeight: 0,
          maxHeight: double.infinity,
          child: Padding(
            padding: EdgeInsetsDirectional.only(bottom: _bottomPad),
            child: Opacity(
              opacity: expandedOpacity,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (badge != null) ...[
                    badge!,
                    Gap(_badgeGap),
                  ],
                  Text(
                    title,
                    maxLines: 3,
                    style: _titleStyle(text)
                        .copyWith(color: colors.text.heading),
                  ),
                  if (subtitle.isNotEmpty) ...[
                    Gap(6.h),
                    Text(
                      subtitle,
                      maxLines: 3,
                      style: _subtitleStyle(text)
                          .copyWith(color: colors.text.secondary),
                    ),
                  ],
                  if (bottom != null) ...[
                    Gap(18.h),
                    bottom!,
                  ],
                ],
              ),
            ),
          ),
        );

    return Container(
      width: double.infinity,
      height: heightInPixels ?? height.h,
      padding: EdgeInsetsDirectional.symmetric(horizontal: MasrafyFresh.screenEdge),
      decoration: BoxDecoration(
        color: colors.bg.layout,
        // The edge a collapsed bar needs once content scrolls beneath it.
        border: Border(
          bottom: BorderSide(
            color: colors.border.main.withValues(alpha: t),
          ),
        ),
        boxShadow: t > 0
            ? [
                BoxShadow(
                  color: colors.text.heading.withValues(alpha: 0.05 * t),
                  blurRadius: 12,
                  offset: const Offset(0, 4),
                ),
              ]
            : null,
      ),
      child: Stack(
        children: [
          // 1. Expanded block — title + subtitle (+ bottom), bottom-aligned.
          // With a [badge] the block's TOP is a tile, so a partly collapsed
          // header would slide it under the pinned back button: clip the block
          // at the button row's bottom edge instead.
          if (expandedOpacity > 0 && badge != null)
            Positioned.fill(
              // Never past the box itself (a fully collapsed bar is only a
              // few px taller than the button row).
              top: math.min(
                topInset + _bandTop + kToolbarHeight,
                heightInPixels ?? height.h,
              ),
              child: ClipRect(child: expanded),
            )
          else if (expandedOpacity > 0)
            expanded,
          // 2. Compact toolbar title — fades in as the header collapses.
          if (collapsedOpacity > 0)
            band(
              Opacity(
                opacity: collapsedOpacity,
                child: Padding(
                  padding: EdgeInsetsDirectional.only(
                    start: onBack != null ? MasrafyFresh.iconButton + 14.w : 0,
                    end: trailing != null ? MasrafyFresh.iconButton + 14.w : 0,
                  ),
                  // FittedBox keeps the WHOLE title visible — it only scales
                  // the font down when the title is too wide (no ellipsis).
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: AlignmentDirectional.centerStart,
                    child: Text(title, maxLines: 1, style: collapsedTitleStyle),
                  ),
                ),
              ),
              AlignmentDirectional.centerStart,
            ),
          // 3. Glass back button, pinned in the band.
          if (onBack != null)
            band(
              MasrafySquareIconButton.back(
                onTap: onBack,
                // Material's own "Back", localized by the app's
                // GlobalMaterialLocalizations — and present in any harness
                // that pumps this header under a bare MaterialApp.
                semanticLabel: MaterialLocalizations.of(context).backButtonTooltip,
              ),
              AlignmentDirectional.centerStart,
            ),
          // 4. Trailing action / step label, pinned top-end.
          if (trailing != null) band(trailing, AlignmentDirectional.centerEnd),
        ],
      ),
    );
  }
}
