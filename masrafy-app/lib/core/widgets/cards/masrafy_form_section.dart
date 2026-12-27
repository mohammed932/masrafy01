import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';

/// One titled group of a Fresh form ("ABOUT YOU", "SECURITY", "NATIONAL ID"):
/// a tracked 12/700 eyebrow, an optional [hint] line under it, and a single
/// white glass card (radius 20) holding [child] with [padding] inside.
///
/// The eyebrow is a semantic header, so a screen reader can jump between
/// the groups of a long form.
class MasrafyFormSection extends StatelessWidget {
  const MasrafyFormSection({
    super.key,
    required this.title,
    required this.child,
    this.hint,
    this.padding,
  });

  final String title;
  final String? hint;
  final Widget child;

  /// Inner padding of the card; 16 all round when null.
  final EdgeInsetsGeometry? padding;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          header: true,
          child: Text(
            title.toUpperCase(),
            style: text.eyebrow.copyWith(color: colors.text.tertiary),
          ),
        ),
        if (hint != null) ...[
          Gap(2.h),
          Text(
            hint!,
            style: text.caption.copyWith(color: colors.text.secondary),
          ),
        ],
        Gap(8.h),
        DecoratedBox(
          decoration: MasrafyFresh.card(colors, radius: 20.r),
          child: Padding(
            padding: padding ?? EdgeInsets.all(16.r),
            child: child,
          ),
        ),
      ],
    );
  }
}
