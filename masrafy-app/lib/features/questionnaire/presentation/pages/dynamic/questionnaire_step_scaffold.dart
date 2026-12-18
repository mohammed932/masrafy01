import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import 'package:app/core/theme/masrafy_fresh.dart';
import 'package:app/core/widgets/common/masrafy_gradient_header.dart';
import 'package:app/core/widgets/keyboard/masrafy_keyboard_inset.dart';
import 'package:app/core/widgets/slivers/masrafy_sliver_gradient_header_delegate.dart';
import 'package:app/core/widgets/steppers/masrafy_segmented_progress.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// Collapse-on-scroll host for one questionnaire step (one backend group).
/// Each step is its OWN [CustomScrollView] with a pinned flat Fresh header
/// (glass back button, "Step n of N", group title, shared subtitle, segmented
/// progress) over the step's questions on the same Mist page. Per-step independent scroll views give each
/// step its own collapse offset, so a short step always opens fully expanded —
/// a single `NestedScrollView` would pre-collapse short steps (Principle
/// XXXIII / A35, scrollable wizard step). Generic sibling of the bespoke
/// `PersonalStepScaffold`, parameterised so every category reuses it.
class QuestionnaireStepScaffold extends StatelessWidget {
  const QuestionnaireStepScaffold({
    super.key,
    required this.title,
    required this.subtitle,
    required this.stepIndex,
    required this.totalSteps,
    required this.onBack,
    required this.child,
  });

  /// Hero title for this step — the backend group title, locale-resolved.
  final String title;

  /// Shared hero subtitle (same across all steps).
  final String subtitle;

  /// 0-based step index — drives the segmented progress fill.
  final int stepIndex;

  /// Total number of steps (groups) — the progress bar segment count.
  final int totalSteps;

  /// Step-back / pop-route handler (owned by the view).
  final VoidCallback onBack;

  /// The step's form `Column` (the scaffold owns the surrounding padding).
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final topInset = MediaQuery.viewPaddingOf(context).top;
    final collapsedHeight = topInset + kToolbarHeight + 14;

    // Hand the shrinking viewport back to the form: as the keyboard rises the
    // delegate collapses the hero IN PLACE toward its compact toolbar, riding
    // the platform inset 1:1 (see MasrafyKeyboardInset — never re-animate it).
    //
    // Collapsing the header rather than scrolling it away is deliberate:
    // EditableText re-reveals the caret with a jumpTo on EVERY inset frame, and
    // jumpTo starts with goIdle(), which would kill an in-flight animateTo on
    // its second frame. This also works on a short step with no scroll extent.
    final keyboardProgress = MasrafyKeyboardInset.progressOf(context);

    return CustomScrollView(
      physics: const BouncingScrollPhysics(
        parent: AlwaysScrollableScrollPhysics(),
      ),
      // The CTA sits in the Scaffold's bottom slot, so the keyboard occludes it
      // rather than hiding it; dragging to dismiss uncovers it again.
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
            keyboardProgress: keyboardProgress,
          ),
        ),
        SliverPadding(
          padding: EdgeInsetsDirectional.fromSTEB(
            MasrafyFresh.screenEdge,
            8.h,
            MasrafyFresh.screenEdge,
            24.h,
          ),
          sliver: SliverToBoxAdapter(child: child),
        ),
      ],
    );
  }
}
