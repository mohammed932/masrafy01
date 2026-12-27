import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';

/// "Ask Masrafy anything" (Fresh): a white glass card with a sky-tinted
/// headset tile, a tracked SUPPORT eyebrow over a 16/700 title, and a trailing
/// chevron. Shared by the home + account screens (Principle XXXIII).
class MasrafySupportCard extends StatelessWidget {
  const MasrafySupportCard({
    super.key,
    required this.label,
    required this.title,
    required this.onTap,
  });

  final String label;
  final String title;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final hue = colors.info.main;

    return MasrafyPressable(
      onTap: onTap,
      semanticLabel: '$label, $title',
      child: Container(
        padding: EdgeInsetsDirectional.fromSTEB(16.w, 14.h, 16.w, 14.h),
        decoration: MasrafyFresh.card(colors, radius: 20.r),
        child: Row(
          children: [
            Container(
              width: MasrafyFresh.iconButton,
              height: MasrafyFresh.iconButton,
              decoration: BoxDecoration(
                color: MasrafyFresh.tint(hue),
                borderRadius: BorderRadius.circular(MasrafyFresh.radiusIcon),
              ),
              child: Icon(Icons.headset_mic_outlined, color: hue, size: 22.r),
            ),
            Gap(14.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    label.toUpperCase(),
                    style: text.eyebrow.copyWith(
                      fontSize: 11.sp,
                      letterSpacing: 1.3.sp,
                      color: colors.info.text,
                    ),
                  ),
                  Gap(2.h),
                  Text(
                    title,
                    style: text.bodyLarge.bold().copyWith(
                          color: colors.text.heading,
                        ),
                  ),
                ],
              ),
            ),
            Icon(
              Icons.chevron_right_rounded,
              size: 22.r,
              color: colors.text.secondary,
            ),
          ],
        ),
      ),
    );
  }
}
