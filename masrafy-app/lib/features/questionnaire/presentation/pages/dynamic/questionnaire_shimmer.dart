import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/widgets/shimmers/masrafy_shimmer.dart';
import 'package:app/core/widgets/shimmers/masrafy_shimmer_box.dart';

/// Shape-matched skeleton for a questionnaire step (Principle XXXIV / A34): the
/// flat header (back, step label, title, subtitle, progress) over label + field
/// placeholders, mirroring the loaded
/// layout. Rendered whenever the cubit is loading, so it re-fires on every
/// reload — not only first load.
class QuestionnaireShimmer extends StatelessWidget {
  const QuestionnaireShimmer({super.key});

  /// Per-field label widths so the sheet reads as varied questions rather than
  /// identical bars.
  static const _labelWidths = <double>[168, 132, 190, 148];

  @override
  Widget build(BuildContext context) {
    final topInset = MediaQuery.of(context).viewPadding.top;

    // `Shimmer.fromColors` masks every opaque pixel, so a filled hero band would
    // sweep as one solid slab. Instead lay out the hero's actual silhouette —
    // back chip, title, subtitle, progress bar — as separate placeholders on a
    // transparent ground, mirroring MasrafyGradientHeader (A35).
    return MasrafyShimmer(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: EdgeInsetsDirectional.fromSTEB(24.w, topInset + 18.h, 24.w, 18.h),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    MasrafyShimmerBox(width: 44, height: 44, radius: 14),
                    MasrafyShimmerBox(width: 72, height: 13, radius: 6),
                  ],
                ),
                Gap(22.h),
                const MasrafyShimmerBox(width: 250, height: 28, radius: 9),
                Gap(10.h),
                const MasrafyShimmerBox(width: 210, height: 14, radius: 6),
                Gap(20.h),
                const MasrafyShimmerBox(height: 4, radius: 999),
              ],
            ),
          ),
          Padding(
            padding: EdgeInsetsDirectional.fromSTEB(24.w, 8.h, 24.w, 24.h),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (var i = 0; i < 4; i++) ...[
                  if (i > 0) Gap(18.h),
                  MasrafyShimmerBox(
                    width: _labelWidths[i % _labelWidths.length],
                    height: 13,
                    radius: 6,
                  ),
                  Gap(8.h),
                  const MasrafyShimmerBox(height: 56, radius: 16),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
