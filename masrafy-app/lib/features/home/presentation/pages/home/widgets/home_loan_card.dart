import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';

/// One loan-type tile of the Home grid (Fresh): a 156-tall glass card with a
/// tinted icon tile top-start, the category name (17/700) and one plain line
/// about what it is for, bottom-aligned.
///
/// Selected = Bank-blue plate + blue edge + a check badge that springs in at
/// the top-end corner, and the icon tile pops. A press sinks the card first.
/// Flow-local (Principle XXXII); one widget per file (XXXVI). Tokens only.
class HomeLoanCard extends StatelessWidget {
  const HomeLoanCard({
    super.key,
    required this.icon,
    required this.hue,
    required this.title,
    required this.hint,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;

  /// The category's own colour — its icon and the wash behind it.
  final Color hue;
  final String title;
  final String hint;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);

    return MasrafyPressable(
      onTap: onTap,
      haptic: true,
      selected: selected,
      semanticLabel: '$title, $hint',
      child: AnimatedContainer(
        duration: MasrafyFresh.medium,
        curve: MasrafyFresh.ease,
        height: 156.h,
        padding: EdgeInsetsDirectional.all(16.r),
        decoration: MasrafyFresh.card(colors, selected: selected),
        child: Stack(
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                TweenAnimationBuilder<double>(
                  key: ValueKey(selected),
                  tween: Tween<double>(begin: selected ? 0.82 : 1, end: 1),
                  duration: MasrafyFresh.slow,
                  curve: Curves.elasticOut,
                  builder: (_, s, child) =>
                      Transform.scale(scale: s, child: child),
                  child: Container(
                    width: MasrafyFresh.iconButton,
                    height: MasrafyFresh.iconButton,
                    decoration: BoxDecoration(
                      color: MasrafyFresh.tint(hue, alpha: 0.15),
                      borderRadius:
                          BorderRadius.circular(MasrafyFresh.radiusIcon),
                    ),
                    child: Icon(icon, size: 22.r, color: hue),
                  ),
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: text.bodyLarge.bold().copyWith(
                            fontSize: 17.sp,
                            color: colors.text.heading,
                            height: 1.25,
                          ),
                    ),
                    Gap(3.h),
                    Text(
                      hint,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: text.bodySmall.copyWith(
                        fontSize: 13.sp,
                        color: colors.text.secondary,
                        height: 1.35,
                      ),
                    ),
                  ],
                ),
              ],
            ),
            PositionedDirectional(
              top: 0,
              end: 0,
              child: AnimatedScale(
                scale: selected ? 1 : 0,
                duration: MasrafyFresh.medium,
                curve: MasrafyFresh.emphasized,
                child: Container(
                  width: 24.r,
                  height: 24.r,
                  decoration: BoxDecoration(
                    color: colors.primary.main,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    Icons.check_rounded,
                    size: 15.r,
                    color: colors.white,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
