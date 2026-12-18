import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_pressable.dart';

/// One side of the National ID on the Edit profile screen (Fresh): a card-
/// shaped (1.58 : 1) blue-tinted frame holding the captured picture, a green
/// tick on its corner once the side is on file, and under it the side's name
/// with a blue "Replace" (or "Add") action.
///
/// The frame states only what the app knows: [status] is the line shown in an
/// empty frame ("Checking…", "Couldn't check", "Tap to upload"), and a stored
/// picture that will not load falls back to the empty frame with
/// [unavailableText] instead of a broken image. Flow-local (Principle XXXII).
class ProfileIdTile extends StatelessWidget {
  const ProfileIdTile({
    super.key,
    required this.label,
    required this.actionLabel,
    required this.status,
    required this.unavailableText,
    required this.onTap,
    this.image,
    this.uploaded = false,
    this.uploading = false,
  });

  final String label;
  final String actionLabel;
  final String status;
  final String unavailableText;
  final VoidCallback? onTap;
  final ImageProvider? image;
  final bool uploaded;
  final bool uploading;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final radius = BorderRadius.circular(14.r);

    Widget empty(String line) => Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.badge_outlined,
              size: 24.r,
              color: colors.primary.main,
            ),
            Gap(4.h),
            Padding(
              padding: EdgeInsetsDirectional.symmetric(horizontal: 8.w),
              child: Text(
                line,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: text.caption
                    .semiBold()
                    .copyWith(color: colors.text.secondary),
              ),
            ),
          ],
        );

    final frame = AspectRatio(
      aspectRatio: 1.58,
      child: Stack(
        fit: StackFit.expand,
        children: [
          DecoratedBox(
            decoration: BoxDecoration(
              color: colors.primary.bg,
              borderRadius: radius,
              border: Border.all(color: colors.primary.border),
            ),
            child: ClipRRect(
              borderRadius: radius,
              child: image == null
                  ? empty(status)
                  : Image(
                      image: image!,
                      fit: BoxFit.cover,
                      gaplessPlayback: true,
                      errorBuilder: (_, __, ___) => empty(unavailableText),
                    ),
            ),
          ),
          if (uploading)
            DecoratedBox(
              decoration: BoxDecoration(
                color: colors.bg.mask,
                borderRadius: radius,
              ),
              child: Center(
                child: SizedBox(
                  width: 22.r,
                  height: 22.r,
                  child: CircularProgressIndicator(
                    strokeWidth: 2.4,
                    color: colors.white,
                  ),
                ),
              ),
            ),
          PositionedDirectional(
            top: 8.r,
            end: 8.r,
            child: AnimatedScale(
              scale: uploaded && !uploading ? 1 : 0,
              duration: MasrafyFresh.medium,
              curve: MasrafyFresh.emphasized,
              child: Container(
                width: 24.r,
                height: 24.r,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: colors.success.main,
                  border: Border.all(color: colors.bg.container, width: 2),
                ),
                child: Icon(
                  Icons.check_rounded,
                  size: 13.r,
                  color: colors.white,
                ),
              ),
            ),
          ),
        ],
      ),
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        MasrafyPressable(
          onTap: onTap,
          semanticLabel: '$label, $actionLabel',
          child: frame,
        ),
        Gap(8.h),
        Row(
          children: [
            Expanded(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: text.body
                    .bold()
                    .copyWith(fontSize: 13.sp, color: colors.text.heading),
              ),
            ),
            ExcludeSemantics(
              child: MasrafyPressable(
                onTap: onTap,
                scale: 0.94,
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: 32.h),
                  child: Padding(
                    padding: EdgeInsetsDirectional.symmetric(horizontal: 4.w),
                    child: Center(
                      widthFactor: 1,
                      child: Text(
                        actionLabel,
                        style: text.body.bold().copyWith(
                              fontSize: 13.sp,
                              color: onTap == null
                                  ? colors.text.disabled
                                  : colors.primary.text,
                            ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
