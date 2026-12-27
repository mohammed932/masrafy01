import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/widgets/shimmers/masrafy_shimmer.dart';
import 'package:app/core/widgets/shimmers/masrafy_shimmer_box.dart';

/// Shape-matched skeleton for a loan-setup step (Principle XXXIV / A34): the flat
/// header (back button, step label, title, subtitle, progress), the chips of the
/// earlier choices, then choice-card placeholders, mirroring the loaded
/// layout. Rendered whenever the availability read is in flight, so it re-fires
/// on every reload — including after a category change — not only first load.
///
/// Laid out as separate placeholders on a transparent ground rather than as
/// filled bands: `Shimmer.fromColors` masks every opaque pixel, so a solid hero
/// block would sweep as one slab instead of reading as a header.
class LoanSetupShimmer extends StatelessWidget {
  const LoanSetupShimmer({super.key, this.cards = 3});

  /// How many card placeholders to lay out. Two on the income step, more on the
  /// program list — the caller says, so the skeleton matches what is coming.
  final int cards;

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
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  children: [
                    MasrafyShimmerBox(width: 78, height: 30, radius: 999),
                    SizedBox(width: 8),
                    MasrafyShimmerBox(width: 92, height: 30, radius: 999),
                  ],
                ),
                Gap(14.h),
                for (var i = 0; i < cards; i++) ...[
                  if (i > 0) Gap(12.h),
                  // 84 ≈ the Fresh choice card: 18r padding, a 48r icon tile,
                  // and a title over a line of description.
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
