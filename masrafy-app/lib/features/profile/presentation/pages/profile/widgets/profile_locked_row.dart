import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';

/// A row inside a profile edit card that is shown but can't be edited — the
/// birthday (immutable once set, Principle XXXVII) and the verified phone
/// (Principle XIII). A faintly greyed plate, the value in the muted tone and a
/// lock with [lockedLabel] at the end, so it reads as fixed before anyone
/// taps it. Flow-local (Principle XXXII).
class ProfileLockedRow extends StatelessWidget {
  const ProfileLockedRow({
    super.key,
    required this.label,
    required this.value,
    required this.lockedLabel,
  });

  final String label;
  final String value;
  final String lockedLabel;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);

    return MergeSemantics(
      child: Container(
        constraints: BoxConstraints(minHeight: 60.h),
        padding: EdgeInsetsDirectional.symmetric(
          horizontal: 16.w,
          vertical: 8.h,
        ),
        color: colors.fill.alter,
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    label,
                    style: text.caption
                        .semiBold()
                        .copyWith(color: colors.text.secondary),
                  ),
                  Gap(2.h),
                  Text(
                    value,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: text.bodyLarge
                        .semiBold()
                        .copyWith(color: colors.text.secondary),
                  ),
                ],
              ),
            ),
            Gap(12.w),
            Icon(
              Icons.lock_outline_rounded,
              size: 16.r,
              color: colors.text.secondary,
            ),
            Gap(6.w),
            Text(
              lockedLabel,
              style: text.caption
                  .semiBold()
                  .copyWith(color: colors.text.secondary),
            ),
          ],
        ),
      ),
    );
  }
}
