import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_gradient_header.dart';
import 'package:app/core/widgets/common/masrafy_stagger_in.dart';
import 'package:app/core/widgets/slivers/masrafy_sliver_gradient_header_delegate.dart';
import 'package:app/core/widgets/steppers/masrafy_segmented_progress.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// Collapse-on-scroll host for one loan-setup step (Fresh).
///
/// Same shape as `QuestionnaireStepScaffold`, and deliberately so: the wizard the
/// customer is about to enter looks exactly like this one, so the two must not
/// read as different products. Each step is its OWN [CustomScrollView] with a
/// pinned flat header — glass back button, "Step n of N" top-end, the question
/// as the title, a one-line subtitle and the segmented progress — then the
/// choices on the same Mist page. Per-step scroll views give each step its own
/// collapse offset, so a short step always opens fully expanded (Principle
/// XXXIII / A35; a shared `NestedScrollView` would pre-collapse them).
///
/// [chips] are the choices already made ("Personal · Surrogate"), as small
/// pills above the list, so a step says what it is narrowing without the
/// customer walking back to check.
///
/// No keyboard handling here, unlike the questionnaire: every step of this wizard
/// is a tap-to-select list with no text input, so there is no inset to ride.
class LoanSetupStepScaffold extends StatelessWidget {
  const LoanSetupStepScaffold({
    super.key,
    required this.title,
    required this.subtitle,
    required this.stepIndex,
    required this.totalSteps,
    required this.onBack,
    required this.child,
    this.chips = const [],
    this.note,
  });

  /// The step's question, as the header title.
  final String title;

  /// One line under the title — what the answer is used for.
  final String subtitle;

  final int stepIndex;
  final int totalSteps;
  final VoidCallback onBack;

  /// The choices made on earlier steps.
  final List<String> chips;

  /// A warning above the choices (e.g. "nothing is on offer for this type").
  final String? note;

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final topInset = MediaQuery.viewPaddingOf(context).top;
    final collapsedHeight = topInset + kToolbarHeight + 14;

    return CustomScrollView(
      physics: const BouncingScrollPhysics(
        parent: AlwaysScrollableScrollPhysics(),
      ),
      slivers: [
        SliverPersistentHeader(
          pinned: true,
          delegate: MasrafySliverGradientHeaderDelegate(
            title: title,
            subtitle: subtitle,
            onBack: onBack,
            stepLabel: l.common_step_of(stepIndex + 1, totalSteps),
            bottom: MasrafySegmentedProgress(
              total: totalSteps,
              current: stepIndex,
            ),
            expandedHeight: MasrafyGradientHeader.expandedHeightFor(
              context,
              title: title,
              subtitle: subtitle,
              hasBack: true,
              bottomExtent: 18.h + 4.h, // Gap(18) + progress bar height
            ),
            collapsedHeight: collapsedHeight,
          ),
        ),
        SliverPadding(
          padding: EdgeInsetsDirectional.fromSTEB(
            MasrafyFresh.screenEdge,
            6.h,
            MasrafyFresh.screenEdge,
            24.h,
          ),
          sliver: SliverToBoxAdapter(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (chips.isNotEmpty) ...[
                  Wrap(
                    spacing: 8.w,
                    runSpacing: 8.h,
                    children: [
                      for (var i = 0; i < chips.length; i++)
                        MasrafyStaggerIn(
                          index: i,
                          child: _ChoiceChip(label: chips[i]),
                        ),
                    ],
                  ),
                  Gap(14.h),
                ],
                if (note != null) ...[
                  Container(
                    padding: EdgeInsetsDirectional.fromSTEB(14.w, 12.h, 14.w, 12.h),
                    decoration: BoxDecoration(
                      color: colors.warning.bg,
                      borderRadius: BorderRadius.circular(MasrafyFresh.radiusIcon),
                      border: Border.all(color: colors.warning.border),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          Icons.info_outline_rounded,
                          size: 18.r,
                          color: colors.warning.text,
                        ),
                        Gap(10.w),
                        Expanded(
                          child: Text(
                            note!,
                            style: text.bodySmall.semiBold().copyWith(
                                  color: colors.warning.text,
                                  height: 1.45,
                                ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  Gap(14.h),
                ],
                child,
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// One earlier choice, as a white pill with a hairline edge.
class _ChoiceChip extends StatelessWidget {
  const _ChoiceChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    return Container(
      padding: EdgeInsetsDirectional.symmetric(horizontal: 12.w, vertical: 7.h),
      decoration: BoxDecoration(
        color: colors.bg.container,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: colors.border.main),
      ),
      child: Text(
        label,
        style: text.caption.semiBold().copyWith(
              fontSize: 13.sp,
              color: colors.text.label,
            ),
      ),
    );
  }
}
