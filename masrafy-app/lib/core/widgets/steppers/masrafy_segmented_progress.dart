import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';

/// The wizards' step bar (Fresh): [total] equal 4px segments, every segment up
/// to and including [current] (0-based) in Bank blue, the rest a navy wash.
///
/// Animated: a segment that becomes filled sweeps its blue in from the reading
/// start (right in Arabic), and one that empties on Back drains the same way,
/// so moving between steps reads as progress rather than a colour swap.
/// Shared by the loan-setup wizard, the questionnaire and the results header
/// (Principle XXXIII).
class MasrafySegmentedProgress extends StatelessWidget {
  const MasrafySegmentedProgress({
    super.key,
    required this.total,
    required this.current,
    this.height = 4,
    this.gap = 6,
  });

  /// Number of segments (steps).
  final int total;

  /// 0-based index of the active step; segments up to and including it fill.
  final int current;

  final double height;
  final double gap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final radius = BorderRadius.circular(height.r);
    return Semantics(
      label: '${current + 1} / $total',
      child: Row(
        children: [
          for (int i = 0; i < total; i++) ...[
            if (i > 0) Gap(gap.w),
            Expanded(
              child: Container(
                height: height.h,
                decoration: BoxDecoration(
                  color: colors.text.heading.withValues(alpha: 0.12),
                  borderRadius: radius,
                ),
                child: TweenAnimationBuilder<double>(
                  // The segment of the step just arrived on starts empty, so
                  // each wizard page sweeps its own segment in as it lands;
                  // the ones behind it are simply full.
                  tween: Tween<double>(
                    begin: i < current ? 1 : 0,
                    end: i <= current ? 1 : 0,
                  ),
                  duration: MasrafyFresh.slow,
                  curve: MasrafyFresh.ease,
                  builder: (context, fill, _) => FractionallySizedBox(
                    alignment: AlignmentDirectional.centerStart,
                    widthFactor: fill,
                    heightFactor: 1,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: colors.primary.main,
                        borderRadius: radius,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
