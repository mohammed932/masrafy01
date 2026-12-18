import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';

/// The "OR" rule between the primary action and the social one (Fresh): two
/// hairlines in the card-edge tone around a tracked 12/700 label. Shared per
/// Principle XXXIII (sign-in + onboarding). Tokens only.
class MasrafyOrDivider extends StatelessWidget {
  const MasrafyOrDivider({super.key, required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final line = Expanded(
      child: Divider(color: colors.border.main, height: 1, thickness: 1),
    );
    return Row(
      children: [
        line,
        Padding(
          padding: EdgeInsetsDirectional.symmetric(horizontal: 12.w),
          child: Text(
            label.toUpperCase(),
            style: text.eyebrow.copyWith(
              color: colors.text.tertiary,
              letterSpacing: 0.96,
            ),
          ),
        ),
        line,
      ],
    );
  }
}
