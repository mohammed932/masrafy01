import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';

/// The primary call to action — the Fresh `.cta`: one solid Bank-blue plate,
/// 56 tall, 18 radius, white 17/700 label with a trailing chevron.
///
/// Kept under its historical name: it used to paint the azure → indigo
/// gradient, and every screen that asks for "the main button" still asks for
/// it by this name. Fresh has ONE action colour, so the gradient is gone.
///
/// Motion: sinks on press, the label cross-fades to a spinner while
/// [isLoading], and the plate eases between enabled and disabled instead of
/// snapping. Tokens only (Principle VIII / A18); the chevron mirrors in RTL.
class MasrafyGradientButton extends StatelessWidget {
  const MasrafyGradientButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.isLoading = false,
    this.height = 56,
    this.fontSize = 17,
    this.showChevron = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool isLoading;
  final double height;
  final double fontSize;

  /// The trailing "go on" chevron. Off for a closing action ("Done").
  final bool showChevron;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final enabled = onPressed != null && !isLoading;
    final radius = BorderRadius.circular(MasrafyFresh.radiusCta);

    return MasrafyPressable(
      onTap: enabled ? onPressed : null,
      scale: 0.97,
      child: AnimatedOpacity(
        opacity: enabled || isLoading ? 1 : 0.45,
        duration: MasrafyFresh.medium,
        curve: MasrafyFresh.ease,
        child: AnimatedContainer(
          duration: MasrafyFresh.medium,
          curve: MasrafyFresh.ease,
          height: height.h,
          width: double.infinity,
          decoration: BoxDecoration(
            color: colors.primary.main,
            borderRadius: radius,
            boxShadow: enabled
                ? [
                    BoxShadow(
                      color: colors.primary.main.withValues(alpha: 0.28),
                      blurRadius: 18,
                      offset: const Offset(0, 8),
                    ),
                  ]
                : const [],
          ),
          child: Center(
            child: AnimatedSwitcher(
              duration: MasrafyFresh.fast,
              transitionBuilder: (child, animation) => FadeTransition(
                opacity: animation,
                child: ScaleTransition(
                  scale: Tween<double>(begin: 0.85, end: 1).animate(animation),
                  child: child,
                ),
              ),
              child: isLoading
                  ? SizedBox(
                      key: const ValueKey('loading'),
                      width: 22.r,
                      height: 22.r,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.4,
                        color: colors.white,
                      ),
                    )
                  : Row(
                      key: const ValueKey('label'),
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Flexible(
                          child: Text(
                            label,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: text.bodyLarge.bold().copyWith(
                                  color: colors.white,
                                  fontSize: fontSize.sp,
                                  height: 1.2,
                                ),
                          ),
                        ),
                        if (showChevron) ...[
                          Gap(8.w),
                          Icon(
                            // matchTextDirection: points left in Arabic.
                            Icons.chevron_right_rounded,
                            size: 22.r,
                            color: colors.white,
                          ),
                        ],
                      ],
                    ),
            ),
          ),
        ),
      ),
    );
  }
}
