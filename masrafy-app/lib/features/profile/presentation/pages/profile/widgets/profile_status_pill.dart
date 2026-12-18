import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';

/// The National-ID verdict as a soft pill (Fresh): green with a tick when both
/// sides are on file ([done]), amber with an ID mark when they are not. The
/// tone is the 10% wash of the hue behind 12/700 text in the full hue.
/// Flow-local (Principle XXXII).
class ProfileStatusPill extends StatelessWidget {
  const ProfileStatusPill({
    super.key,
    required this.label,
    required this.done,
  });

  final String label;
  final bool done;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final hue = done ? colors.success.main : colors.warning.text;

    return Container(
      padding: EdgeInsetsDirectional.symmetric(horizontal: 12.w, vertical: 5.h),
      decoration: BoxDecoration(
        color: MasrafyFresh.tint(done ? colors.success.main : colors.warning.main,
            alpha: 0.10),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            done ? Icons.check_rounded : Icons.badge_outlined,
            size: 14.r,
            color: hue,
          ),
          Gap(6.w),
          Flexible(
            child: Text(
              label,
              style: text.caption.bold().copyWith(color: hue),
            ),
          ),
        ],
      ),
    );
  }
}
