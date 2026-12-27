import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';

/// One label/value line in the [MatchSummaryCard].
typedef MatchSummaryRow = ({String label, String value});

/// "Your request" — the loan the customer asked for, as label ↔ value rows on
/// one white glass card split by inset hairlines (Fresh). Feature-shared
/// (Principle XXXIII) — the results and offer-details screens both render it.
/// UI-only; callers pass localized rows.
class MatchSummaryCard extends StatelessWidget {
  const MatchSummaryCard({super.key, required this.rows});

  final List<MatchSummaryRow> rows;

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
              padding: EdgeInsetsDirectional.symmetric(vertical: 12.h),
              decoration: i == rows.length - 1
                  ? null
                  : BoxDecoration(
                      border: Border(
                        bottom: BorderSide(color: colors.border.split),
                      ),
                    ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    rows[i].label,
                    style: text.body.copyWith(
                      fontSize: 14.sp,
                      color: colors.text.secondary,
                    ),
                  ),
                  // A bank program name is long enough to overflow the row,
                  // so it wraps toward the label instead of painting past the
                  // card edge.
                  Expanded(
                    child: Padding(
                      padding: EdgeInsetsDirectional.only(start: 12.w),
                      child: Text(
                        rows[i].value,
                        textAlign: TextAlign.end,
                        style: text.body.extraBold().copyWith(
                              fontSize: 14.sp,
                              color: colors.text.heading,
                            ),
                      ),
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
