import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/widgets/shimmers/masrafy_shimmer.dart';
import 'package:app/core/widgets/shimmers/masrafy_shimmer_box.dart';

/// Shape-matched skeleton for the business-loan form (Principle XXXIV): the
/// flat header (back button, step label, title, subtitle, progress) and three
/// activity-card placeholders. Rendered on every read of the form, retries
/// included.
class BusinessLeadShimmer extends StatelessWidget {
  const BusinessLeadShimmer({super.key});

  @override
  Widget build(BuildContext context) {
    final topInset = MediaQuery.of(context).viewPadding.top;

    return MasrafyShimmer(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding:
                EdgeInsetsDirectional.fromSTEB(24.w, topInset + 18.h, 24.w, 18.h),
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
                const MasrafyShimmerBox(width: 240, height: 28, radius: 9),
                Gap(10.h),
                const MasrafyShimmerBox(width: 200, height: 14, radius: 6),
                Gap(20.h),
                const MasrafyShimmerBox(height: 4, radius: 999),
              ],
            ),
          ),
          Padding(
            padding: EdgeInsetsDirectional.fromSTEB(24.w, 6.h, 24.w, 24.h),
            child: Column(
              children: [
                for (var i = 0; i < 3; i++) ...[
                  if (i > 0) Gap(12.h),
                  // ≈ the Fresh choice card with an icon tile and a line of
                  // examples under the title.
                  const MasrafyShimmerBox(height: 84, radius: 22),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
