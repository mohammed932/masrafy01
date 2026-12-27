import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';

/// One figure in an offer card's three-up row (Fresh): a soft navy-washed
/// cell, a small label and the figure bold in its hue — rate blue, monthly
/// navy, total green. The figure scales down rather than wrapping.
///
/// Shared by the results and saved-offers cards (Principle XXXIII).
/// [onTint] gives the cell a white plate, for a card that is itself tinted
/// (the results' top pick).
class MasrafyKpiCell extends StatelessWidget {
  const MasrafyKpiCell({
    super.key,
    required this.label,
    required this.value,
    required this.valueColor,
    this.onTint = false,
  });

  final String label;
  final String value;
  final Color valueColor;
  final bool onTint;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    return Container(
      padding: EdgeInsetsDirectional.symmetric(horizontal: 8.w, vertical: 12.h),
      decoration: BoxDecoration(
        color: onTint ? colors.bg.container : colors.fill.quaternary,
        borderRadius: BorderRadius.circular(MasrafyFresh.radiusIcon),
        border: Border.all(
          color: onTint ? colors.primary.border : colors.fill.tertiary,
        ),
      ),
      child: Column(
        children: [
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: text.caption.copyWith(color: colors.text.tertiary),
          ),
          Gap(4.h),
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              value,
              maxLines: 1,
              style: text.bodyLarge.extraBold().copyWith(
                    fontSize: 18.sp,
                    color: valueColor,
                    height: 1.2,
                  ),
            ),
          ),
        ],
      ),
    );
  }
}
