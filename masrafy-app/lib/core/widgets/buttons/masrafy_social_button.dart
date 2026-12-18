import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';

/// Social-provider button (Google) on the sign-in screen and the final
/// onboarding slide — the Fresh secondary action: a white "glass" plate (1px
/// edge, soft navy lift), 56 tall with the CTA's 18 radius, the provider mark
/// at its own colours (never tinted) and a 16/700 navy label. Shared per
/// Principle XXXIII.
///
/// Sized as a peer of [MasrafyGradientButton]: same height, same radius — only
/// the weight of the surface separates the secondary action from the primary.
class MasrafySocialButton extends StatelessWidget {
  const MasrafySocialButton({
    super.key,
    required this.iconAsset,
    required this.label,
    required this.onTap,
    this.isLoading = false,
    this.height = 56,
  });

  /// Path of the provider's SVG mark (e.g. `MasrafyAssets.kSocialGoogle`).
  final String iconAsset;
  final String label;
  final VoidCallback? onTap;
  final bool isLoading;
  final double height;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final enabled = onTap != null && !isLoading;

    return MasrafyPressable(
      onTap: enabled ? onTap : null,
      semanticLabel: label,
      child: AnimatedOpacity(
        duration: MasrafyFresh.medium,
        curve: MasrafyFresh.ease,
        opacity: enabled || isLoading ? 1 : 0.6,
        child: Container(
          height: height.h,
          width: double.infinity,
          decoration: MasrafyFresh.card(
            colors,
            radius: MasrafyFresh.radiusCta,
          ),
          alignment: Alignment.center,
          child: isLoading
              ? SizedBox(
                  width: 20.r,
                  height: 20.r,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: colors.primary.main,
                  ),
                )
              : Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    SvgPicture.asset(iconAsset, width: 20.r, height: 20.r),
                    Gap(10.w),
                    Flexible(
                      child: Text(
                        label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: text.bodyLarge.bold().copyWith(
                              color: colors.text.heading,
                            ),
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}
