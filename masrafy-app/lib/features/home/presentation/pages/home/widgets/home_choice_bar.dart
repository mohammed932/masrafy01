import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';

/// The Home "Your choice" bar (Fresh): a 72-tall glass card with a soft blue
/// edge, riding above the shell's floating nav. Start side says what the
/// customer picked ("Your choice" over the loan's name, cross-fading when the
/// pick changes); end side is a compact Bank-blue Continue with a trailing
/// arrow that mirrors in RTL.
///
/// Flow-local (Principle XXXII); one widget per file (XXXVI). Tokens only.
class HomeChoiceBar extends StatelessWidget {
  const HomeChoiceBar({
    super.key,
    required this.label,
    required this.choice,
    required this.continueLabel,
    required this.onContinue,
  });

  /// "Your choice".
  final String label;

  /// The picked loan's name ("Personal loan").
  final String choice;
  final String continueLabel;
  final VoidCallback? onContinue;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final isDark = colors.brightness == Brightness.dark;

    return Container(
      height: 72.h,
      padding: EdgeInsetsDirectional.fromSTEB(18.w, 10.h, 10.w, 10.h),
      decoration: MasrafyFresh.card(
        colors,
        borderColor: colors.primary.border,
      ).copyWith(
        boxShadow: [
          ...MasrafyFresh.shadow(colors),
          BoxShadow(
            color: (isDark ? Colors.black : colors.text.heading)
                .withValues(alpha: isDark ? 0.3 : 0.08),
            blurRadius: 20,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: text.caption.semiBold().copyWith(
                        fontSize: 12.sp,
                        color: colors.text.secondary,
                        height: 1.25,
                      ),
                ),
                Gap(2.h),
                AnimatedSwitcher(
                  duration: MasrafyFresh.medium,
                  switchInCurve: MasrafyFresh.ease,
                  switchOutCurve: MasrafyFresh.ease,
                  layoutBuilder: (current, previous) => Stack(
                    alignment: AlignmentDirectional.centerStart,
                    children: [...previous, if (current != null) current],
                  ),
                  transitionBuilder: (child, animation) => FadeTransition(
                    opacity: animation,
                    child: SlideTransition(
                      position: Tween<Offset>(
                        begin: const Offset(0, 0.35),
                        end: Offset.zero,
                      ).animate(animation),
                      child: child,
                    ),
                  ),
                  child: Text(
                    choice,
                    key: ValueKey(choice),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: text.bodyLarge.extraBold().copyWith(
                          fontSize: 16.sp,
                          color: colors.text.heading,
                          height: 1.25,
                        ),
                  ),
                ),
              ],
            ),
          ),
          Gap(12.w),
          _ContinueButton(label: continueLabel, onTap: onContinue),
        ],
      ),
    );
  }
}

/// Compact Bank-blue Continue: 52 tall, content-sized, 16 radius, label +
/// arrow. Sinks on press; dims when [onTap] is null.
class _ContinueButton extends StatelessWidget {
  const _ContinueButton({required this.label, required this.onTap});
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final enabled = onTap != null;

    return MasrafyPressable(
      onTap: onTap,
      scale: 0.95,
      semanticLabel: label,
      child: AnimatedOpacity(
        opacity: enabled ? 1 : 0.45,
        duration: MasrafyFresh.medium,
        curve: MasrafyFresh.ease,
        child: Container(
          height: 52.h,
          padding: EdgeInsetsDirectional.symmetric(horizontal: 20.w),
          decoration: BoxDecoration(
            color: colors.primary.main,
            borderRadius: BorderRadius.circular(MasrafyFresh.radiusField),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                label,
                maxLines: 1,
                style: text.bodyLarge.bold().copyWith(
                      fontSize: 16.sp,
                      color: colors.white,
                      height: 1.2,
                    ),
              ),
              Gap(8.w),
              // matchTextDirection: points left in Arabic.
              Icon(
                Icons.arrow_forward_rounded,
                size: 18.r,
                color: colors.white,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
