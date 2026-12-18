import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';

/// One Account-menu row (Fresh): a 42px tile washed in [iconColor] holding the
/// line icon, the 16/700 title, and a chevron. It is a ROW — the grouping card
/// around it belongs to the page. [destructive] paints the title in the tile's
/// colour and drops the chevron ("Log out" leaves, it does not open a screen).
/// Flow-local to the account flow (Principle XXXII); UI-only.
class AccountMenuTile extends StatelessWidget {
  const AccountMenuTile({
    super.key,
    required this.icon,
    required this.iconColor,
    required this.title,
    required this.onTap,
    this.destructive = false,
  });

  final IconData icon;
  final Color iconColor;
  final String title;
  final VoidCallback onTap;
  final bool destructive;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);

    return MasrafyPressable(
      onTap: onTap,
      scale: 0.98,
      semanticLabel: title,
      child: Padding(
        padding: EdgeInsetsDirectional.fromSTEB(14.w, 12.h, 14.w, 12.h),
        child: Row(
          children: [
            Container(
              width: 42.r,
              height: 42.r,
              decoration: BoxDecoration(
                color: MasrafyFresh.tint(iconColor, alpha: 0.14),
                borderRadius: BorderRadius.circular(13.r),
              ),
              child: Icon(icon, color: iconColor, size: 21.r),
            ),
            Gap(14.w),
            Expanded(
              child: Text(
                title,
                style: text.bodyLarge.bold().copyWith(
                      color: destructive ? iconColor : colors.text.heading,
                    ),
              ),
            ),
            if (!destructive)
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
