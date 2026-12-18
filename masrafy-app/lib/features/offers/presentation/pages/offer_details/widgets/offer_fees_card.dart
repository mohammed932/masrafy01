import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';

/// One fee/charge line in the [OfferFeesCard]; [valueColor] carries the accent
/// (orange for a cost, green for a perk).
typedef OfferFeeRow = ({String label, String value, Color valueColor});

/// "Fees and charges" on the offer-details screen (Fresh): one white glass
/// card, a row per line split by inset hairlines, the label in navy and the
/// figure bold in its hue. Flow-local (Principle XXXII); UI-only.
class OfferFeesCard extends StatelessWidget {
  const OfferFeesCard({super.key, required this.rows});

  final List<OfferFeeRow> rows;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);

    return Container(
      width: double.infinity,
      padding: EdgeInsetsDirectional.symmetric(horizontal: 16.w, vertical: 4.h),
      decoration: MasrafyFresh.card(colors, radius: 20.r),
      child: Column(
        children: [
          for (int i = 0; i < rows.length; i++)
            Container(
              padding: EdgeInsetsDirectional.symmetric(vertical: 13.h),
              decoration: BoxDecoration(
                border: i == rows.length - 1
                    ? null
                    : Border(bottom: BorderSide(color: colors.border.split)),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      rows[i].label,
                      style: text.body.copyWith(
                        fontSize: 14.sp,
                        color: colors.text.primary,
                      ),
                    ),
                  ),
                  SizedBox(width: 12.w),
                  Text(
                    rows[i].value,
                    style: text.body.extraBold().copyWith(
                          fontSize: 14.sp,
                          color: rows[i].valueColor,
                        ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
