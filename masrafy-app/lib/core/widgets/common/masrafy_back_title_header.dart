import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/buttons/masrafy_square_icon_button.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// Plain screen header on the Mist page (Fresh) — for flat screens that have
/// no collapsing header (so A35 does not apply). Two shapes:
///
/// - a TAB ROOT ([onBack] null): the big 30/800 screen title, with an
///   optional [subtitle] under it ("1 offer you're keeping an eye on");
/// - a PUSHED screen: the 44px glass back button, then a 22/800 title (and
///   the optional [subtitle] under it, 13 slate) on the same row, with an
///   optional [action] (a heart, say) at the end.
///
/// The title fades and rises in on first build. Shared across the account,
/// saved-offers, profile and applications screens (Principle XXXIII).
class MasrafyBackTitleHeader extends StatelessWidget {
  const MasrafyBackTitleHeader({
    super.key,
    required this.title,
    this.onBack,
    this.subtitle,
    this.action,
  });

  final String title;

  /// Back handler. When `null` the screen is a tab root: no back button and
  /// the big title.
  final VoidCallback? onBack;

  final String? subtitle;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final isRoot = onBack == null;

    final titleText = Text(
      title,
      style: (isRoot
              ? text.display
              : text.heading4.extraBold().copyWith(
                    fontSize: 22.sp,
                    letterSpacing: -0.22.sp,
                  ))
          .copyWith(color: colors.text.heading),
    );

    return Padding(
      padding: EdgeInsetsDirectional.fromSTEB(
        MasrafyFresh.screenEdge,
        isRoot ? 24.h : 16.h,
        MasrafyFresh.screenEdge,
        8.h,
      ),
      child: _Rise(
        child: isRoot
            ? Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(child: titleText),
                      if (action != null) action!,
                    ],
                  ),
                  if (subtitle != null) ...[
                    Gap(4.h),
                    Text(
                      subtitle!,
                      style: text.body.copyWith(
                        fontSize: 15.sp,
                        color: colors.text.secondary,
                      ),
                    ),
                  ],
                ],
              )
            : Row(
                children: [
                  MasrafySquareIconButton.back(
                    onTap: onBack,
                    semanticLabel: l.common_back,
                  ),
                  Gap(14.w),
                  Expanded(
                    child: subtitle == null
                        ? titleText
                        : Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              titleText,
                              Text(
                                subtitle!,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: text.bodySmall.copyWith(
                                  fontSize: 13.sp,
                                  color: colors.text.secondary,
                                ),
                              ),
                            ],
                          ),
                  ),
                  if (action != null) ...[Gap(8.w), action!],
                ],
              ),
      ),
    );
  }
}

class _Rise extends StatelessWidget {
  const _Rise({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (MasrafyFresh.reduceMotion(context)) return child;
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: MasrafyFresh.slow,
      curve: MasrafyFresh.ease,
      builder: (_, t, child) => Opacity(
        opacity: t,
        child: Transform.translate(offset: Offset(0, (1 - t) * 8.h), child: child),
      ),
      child: child,
    );
  }
}
