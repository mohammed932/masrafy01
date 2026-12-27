import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';

/// One section of the Fresh profile screens: a tracked 12/700 eyebrow
/// ("PERSONAL INFORMATION"), an optional [hint] under it and a [trailing]
/// affordance at the row's end (the Edit link, the "Uploaded" pill), over a
/// single glass card holding [child].
///
/// The card clips, so a row that tints itself on focus fills its corner
/// instead of painting past the radius. [padding] is the card's inner
/// padding — none for full-bleed rows, some for a grid of tiles.
class ProfileFormSection extends StatelessWidget {
  const ProfileFormSection({
    super.key,
    required this.title,
    required this.child,
    this.hint,
    this.trailing,
    this.padding = EdgeInsetsDirectional.zero,
  });

  final String title;
  final String? hint;
  final Widget? trailing;
  final Widget child;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final radius = BorderRadius.circular(20.r);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ConstrainedBox(
          constraints: BoxConstraints(minHeight: 28.h),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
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
                  ],
                ),
              ),
              if (trailing != null) ...[Gap(8.w), trailing!],
            ],
          ),
        ),
        Gap(8.h),
        DecoratedBox(
          decoration: MasrafyFresh.card(colors, radius: 20.r),
          child: ClipRRect(
            borderRadius: radius,
            child: Padding(padding: padding, child: child),
          ),
        ),
      ],
    );
  }
}
