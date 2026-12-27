import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:gap/gap.dart';

import 'package:app/core/theme/colors/masrafy_color_theme.dart';
import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/theme/typography/masrafy_text_theme.dart';
import 'package:app/core/widgets/common/masrafy_gradient_header.dart';
import 'package:app/core/widgets/common/masrafy_stagger_in.dart';
import 'package:app/core/widgets/keyboard/masrafy_keyboard_inset.dart';
import 'package:app/core/widgets/slivers/masrafy_sliver_gradient_header_delegate.dart';
import 'package:app/core/widgets/steppers/masrafy_segmented_progress.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// Collapse-on-scroll host for one step of the business-loan form (Fresh).
///
/// The same shape as the loan-setup and questionnaire steps, so the business
/// form reads as the same product: its own [CustomScrollView] per step with a
/// pinned flat header — back button, "Step n of 3", the question as the title,
/// a line under it and the segmented progress (Principle XXXIII / A35). The
/// contact step types, so the header collapses with the keyboard as the
/// questionnaire's does ([MasrafyKeyboardInset]).
///
/// [chips] are the answers already given ("Industrial · 1 to 20 million EGP").
class BusinessLeadStepScaffold extends StatelessWidget {
  const BusinessLeadStepScaffold({
    super.key,
    required this.title,
    required this.subtitle,
    required this.stepIndex,
    required this.totalSteps,
    required this.onBack,
    required this.child,
    this.chips = const [],
  });

  final String title;
  final String subtitle;
  final int stepIndex;
  final int totalSteps;
  final VoidCallback onBack;
  final List<String> chips;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final topInset = MediaQuery.viewPaddingOf(context).top;
    final collapsedHeight = topInset + kToolbarHeight + 14;

    return CustomScrollView(
      physics: const BouncingScrollPhysics(
        parent: AlwaysScrollableScrollPhysics(),
      ),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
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
            keyboardProgress: MasrafyKeyboardInset.progressOf(context),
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
                          child: _AnswerChip(label: chips[i]),
                        ),
                    ],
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

/// One answer already given, as a white pill with a hairline edge.
class _AnswerChip extends StatelessWidget {
  const _AnswerChip({required this.label});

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
