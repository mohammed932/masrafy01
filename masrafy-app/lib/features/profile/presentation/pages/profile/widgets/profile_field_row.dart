import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';

/// One read-only row of a [ProfileInfoCard] (Fresh Profile): a 40px blue-tinted
/// icon tile, the 12/600 label over the 16/700 value, an optional [trailing]
/// mark (the lock on a field that can't be changed), and a hairline under it
/// unless it is the card's last row. Flow-local (Principle XXXII).
class ProfileFieldRow extends StatelessWidget {
  const ProfileFieldRow({
    super.key,
    required this.icon,
    required this.label,
    required this.value,
    this.trailing,
    this.showDivider = true,
  });

  final IconData icon;
  final String label;
  final String value;
  final Widget? trailing;
  final bool showDivider;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        MergeSemantics(
          child: Padding(
            padding: EdgeInsetsDirectional.symmetric(
              horizontal: 16.w,
              vertical: 14.h,
            ),
            child: Row(
              children: [
                Container(
                  width: 40.r,
                  height: 40.r,
                  decoration: BoxDecoration(
                    color: MasrafyFresh.tint(colors.primary.main, alpha: 0.10),
                    borderRadius: BorderRadius.circular(12.r),
                  ),
                  child: Icon(icon, size: 20.r, color: colors.primary.main),
                ),
                Gap(14.w),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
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
                        style: text.bodyLarge
                            .bold()
                            .copyWith(color: colors.text.heading),
                      ),
                    ],
                  ),
                ),
                if (trailing != null) ...[Gap(8.w), trailing!],
              ],
            ),
          ),
        ),
        if (showDivider)
          Padding(
            padding: EdgeInsetsDirectional.symmetric(horizontal: 16.w),
            child: Divider(height: 1, thickness: 1, color: colors.border.split),
          ),
      ],
    );
  }
}
