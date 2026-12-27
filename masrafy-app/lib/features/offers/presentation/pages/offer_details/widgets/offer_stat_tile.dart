import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_count_up.dart';

/// One key figure on the offer-details screen (Fresh): a white glass tile with
/// a tracked uppercase label, the figure in its hue (navy duration, orange
/// interest, green total), and a muted caption under it ("EGP extra").
///
/// When [countTo] is set the figure counts up to it on first draw, landing on
/// [value] exactly. When [icon] is set it sits in a small badge washed in the
/// figure's hue, beside the label. Flow-local (Principle XXXII); UI-only.
class OfferStatTile extends StatelessWidget {
  const OfferStatTile({
    super.key,
    required this.label,
    required this.value,
    required this.caption,
    required this.valueColor,
    this.countTo,
    this.icon,
  });

  final String label;
  final String value;
  final String caption;
  final Color valueColor;

  /// The whole number [value] is a formatted copy of — set to animate.
  final int? countTo;

  /// Optional glyph beside the label, tinted like the figure.
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final valueStyle = text.heading5.extraBold().copyWith(
          fontSize: 18.sp,
          height: 1.2,
          color: valueColor,
        );

    return Container(
      padding: EdgeInsetsDirectional.fromSTEB(12.w, 12.h, 12.w, 12.h),
      decoration: MasrafyFresh.card(colors, radius: MasrafyFresh.radiusTile),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (icon != null) ...[
                Container(
                  width: 26.r,
                  height: 26.r,
                  decoration: BoxDecoration(
                    color: valueColor.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(8.r),
                  ),
                  child: Icon(icon, size: 15.r, color: valueColor),
                ),
                Gap(8.w),
              ],
              Expanded(
                child: Text(
                  label.toUpperCase(),
                  maxLines: 2,
                  style: text.eyebrow.copyWith(
                    fontSize: 10.sp,
                    color: colors.text.tertiary,
                  ),
                ),
              ),
            ],
          ),
          Gap(6.h),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: AlignmentDirectional.centerStart,
            child: countTo == null
                ? Text(value, maxLines: 1, style: valueStyle)
                : MasrafyCountUp(
                    value: countTo!,
                    // The final frame must read exactly [value].
                    format: (n) => n == countTo ? value : _group(n),
                    style: valueStyle,
                  ),
          ),
          Gap(2.h),
          Text(
            caption,
            style: text.caption.copyWith(
              fontSize: 12.sp,
              color: colors.text.secondary,
            ),
          ),
        ],
      ),
    );
  }

  /// Thousands-grouped intermediate frame, matching the final figure's shape.
  String _group(int n) {
    final digits = n.toString();
    final out = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      if (i > 0 && (digits.length - i) % 3 == 0) out.write(',');
      out.write(digits[i]);
    }
    return out.toString();
  }
}
