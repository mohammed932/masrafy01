part of 'results.imports.dart';

/// Offers list — "Your top matches are ready" (Fresh). The collapsing flat
/// header (Principle XXXIII / A35) over the request summary and the ranked
/// [MatchOfferCard]s, each rising in turn. The single
/// route-level widget for this file (Principle XXXVI). The offers are fetched
/// live: [MatchingResultsCubit] runs `/api/v1/apply` from [MatchResultsArgs]'
/// request; a shape-matched shimmer shows while loading (Principle XXXIV).
@RoutePage()
class MatchResultsPage extends StatelessWidget {
  const MatchResultsPage({super.key, required this.args});

  final MatchResultsArgs args;

  @override
  Widget build(BuildContext context) {
    final request = args.request;
    if (request == null) {
      // Static offers (saved-offer / past-application summaries, tests) — no
      // apply call, no cubit needed.
      return _MatchResultsView(args: args);
    }
    return BlocProvider<MatchingResultsCubit>(
      create: (_) => getIt<MatchingResultsCubit>()..submit(request),
      child: _MatchResultsView(args: args),
    );
  }
}

class _MatchResultsView extends StatelessWidget {
  const _MatchResultsView({required this.args});

  final MatchResultsArgs args;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final l = AppLocalizations.of(context);
    final topInset = MediaQuery.of(context).viewPadding.top;
    // No offer to show: "Your top matches are ready" read wrong above
    // "No offers yet", so the header says what to do instead. Static
    // summaries (no request) always carry offers and have no cubit.
    final noMatches = args.request != null &&
        context.select<MatchingResultsCubit, bool>((c) => c.state.isEmpty);
    final title = noMatches ? l.results_title_none : l.results_title;
    final subtitle = noMatches ? l.results_subtitle_none : l.results_subtitle;

    return Scaffold(
      backgroundColor: colors.bg.layout,
      body: CustomScrollView(
        physics: const BouncingScrollPhysics(
          parent: AlwaysScrollableScrollPhysics(),
        ),
        slivers: [
          SliverPersistentHeader(
            pinned: true,
            delegate: MasrafySliverGradientHeaderDelegate(
              title: title,
              subtitle: subtitle,
              onBack: () => context.router.maybePop(),
              bottom: const MasrafySegmentedProgress(total: 5, current: 4),
              expandedHeight: MasrafyGradientHeader.expandedHeightFor(
                context,
                title: title,
                subtitle: subtitle,
                hasBack: true,
                bottomExtent: 18.h + 4.h, // Gap(18) + progress bar height
              ),
              collapsedHeight: topInset + kToolbarHeight + 14,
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
              child: args.request == null
                  ? _ResultsContent(args: args, offers: args.offers)
                  : BlocBuilder<MatchingResultsCubit, MatchingResultsState>(
                      builder: (ctx, state) {
                        if (state.isLoading) {
                          return const _ResultsSkeleton();
                        }
                        if (state.needsProfile) {
                          return _ResultsProfileGate(
                            onComplete: () =>
                                ctx.router.push(CompleteProfileRoute()),
                          );
                        }
                        if (state.isError) {
                          return MasrafyFetchErrorState(
                            onRetry: () => ctx
                                .read<MatchingResultsCubit>()
                                .submit(args.request!),
                          );
                        }
                        if (state.noBankFits) {
                          // v37.14.0 — every mortgage bank's limits broke on
                          // these numbers, and the server worked out the
                          // most they could borrow. Said as the amount to
                          // ask for instead; whole pounds, rounded down so
                          // the figure never overshoots the limit.
                          final most = state.mostYouCanBorrowEGP!;
                          return MasrafyNoItemsState(
                            icon: Icons.home_work_outlined,
                            title: l.results_empty_title,
                            body: most <= 0
                                ? l.results_no_fit_installments_take_all
                                : (state.mostLimitedByUnitValue
                                    // The unit's value set the figure, not
                                    // the income: say that (v37.14.1).
                                    ? l.results_no_fit_most_by_unit_value
                                    : l.results_no_fit_most_you_can_borrow)(
                                    l.results_amount_egp(
                                      NumberFormat.decimalPattern()
                                          .format(most.floor()),
                                    ),
                                  ),
                            actionLabel: l.results_edit_answers,
                            onAction: () => ctx.router.maybePop(),
                          );
                        }
                        if (state.isEmpty && state.noRateForAnswers) {
                          // Said, not left as "no offers": the answers are
                          // outside every bank's rate table, which the
                          // applicant can fix by changing them.
                          return MasrafyNoItemsState(
                            icon: Icons.percent_rounded,
                            title: l.results_no_rate_title,
                            body: args.loanTypeKey == 'car'
                                ? l.results_no_rate_body_car
                                : l.results_no_rate_body,
                            actionLabel: l.results_edit_answers,
                            onAction: () => ctx.router.maybePop(),
                          );
                        }
                        if (state.isEmpty && state.noOfferReasons.isNotEmpty) {
                          // No offer at all: say what stopped each bank,
                          // so the applicant can fix it and try again.
                          return NoOfferReasonsView(
                            reasons: state.noOfferReasons,
                            onEditAnswers: () => ctx.router.maybePop(),
                          );
                        }
                        if (state.isEmpty) {
                          return MasrafyNoItemsState(
                            icon: Icons.search_off_rounded,
                            title: l.results_empty_title,
                            body: l.results_empty_body,
                            actionLabel: l.results_edit_answers,
                            onAction: () => ctx.router.maybePop(),
                          );
                        }
                        return _ResultsContent(
                          args: args,
                          offers: state.offers,
                        );
                      },
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Loaded state — the summary card + ranked offer cards (the original layout).
class _ResultsContent extends StatelessWidget {
  const _ResultsContent({required this.args, required this.offers});

  final MatchResultsArgs args;
  final List<MatchOffer> offers;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final typeLabel = loanTypeLabel(l, args.loanTypeKey);
    var slot = 0;
    return Column(
      children: [
        // Labelled as the REQUEST, not as the deal: each card below carries its
        // own amount and term, and those legitimately differ per bank once the
        // program ceiling or the debt-burden cap bites. Unlabelled, this card
        // read as "your loan is 1,000,000 over 6 months" while every card under
        // it said 12 months.
        MasrafyStaggerIn(
          index: slot++,
          child: MatchSummaryCard(
            rows: [
              (label: l.results_loan_type, value: typeLabel),
              (
                label: l.results_requested,
                value: l.results_amount_egp(
                  NumberFormat.decimalPattern().format(args.amount),
                ),
              ),
              // Only when the applicant asked for one. The car questionnaire
              // never asks, so its request carries no tenor and the row used to
              // read "0 months"; each card below states the term it was priced on.
              if (args.durationMonths > 0)
                (
                  label: l.results_requested_duration,
                  value: l.results_months(args.durationMonths),
                ),
            ],
          ),
        ),
        // Only on a live run: a static summary (saved / past) shows its own set.
        if (args.request != null && offers.isNotEmpty) ...[
          Gap(16.h),
          MasrafyStaggerIn(
            index: slot++,
            child: Text(
              l.offer_top_matches_note(offers.length),
              textAlign: TextAlign.center,
              style: MasrafyTextTheme.of(context).bodySmall.copyWith(
                    color: MasrafyColorTheme.of(context).text.secondary,
                  ),
            ),
          ),
        ],
        for (final offer in offers) ...[
          Gap(14.h),
          MasrafyStaggerIn(
            index: slot++,
            child: MatchOfferCard(
              offer: offer,
              productLabel: typeLabel,
              financesUnit: args.loanTypeKey == 'mortgage',
              onViewOffer: () => context.router.push(
                OfferDetailsRoute(offer: offer, summary: args),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

/// Shape-matched shimmer mirroring the summary card + ranked offer cards
/// (Principle XXXIV — re-fires on every reload, never a centered spinner).
/// `Shimmer.fromColors` masks every opaque pixel, so cards use a transparent
/// fill + border and only the inner placeholders sweep — reading as content
/// loading, not solid slabs.
class _ResultsSkeleton extends StatelessWidget {
  const _ResultsSkeleton();

  @override
  Widget build(BuildContext context) {
    return MasrafyShimmer(
      child: Column(
        children: [
          const _SummaryCardSkeleton(),
          for (var i = 0; i < 3; i++) ...[
            Gap(14.h),
            _OfferCardSkeleton(topPick: i == 0),
          ],
        ],
      ),
    );
  }
}

/// Skeleton for [MatchSummaryCard] — three label/value rows in a card outline.
class _SummaryCardSkeleton extends StatelessWidget {
  const _SummaryCardSkeleton();

  static const _valueWidths = <double>[88, 116, 96];

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return Container(
      padding: EdgeInsetsDirectional.symmetric(horizontal: 16.w, vertical: 4.h),
      decoration: BoxDecoration(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(20.r),
        border: Border.all(color: colors.border.main),
      ),
      child: Column(
        children: [
          for (var i = 0; i < 3; i++) ...[
            Padding(
              padding: EdgeInsetsDirectional.symmetric(vertical: 9.h),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const MasrafyShimmerBox(width: 82, height: 12, radius: 6),
                  MasrafyShimmerBox(
                    width: _valueWidths[i % _valueWidths.length],
                    height: 13,
                    radius: 6,
                  ),
                ],
              ),
            ),
            if (i < 2) Divider(height: 1, color: colors.border.split),
          ],
        ],
      ),
    );
  }
}

/// Skeleton for [MatchOfferCard]: two bars where the bank name and the
/// program/type subline land, then the KPI row, the max-borrow band and the
/// CTA. The [topPick] card mirrors the blue-edged top-pick variant.
class _OfferCardSkeleton extends StatelessWidget {
  const _OfferCardSkeleton({required this.topPick});

  final bool topPick;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return Container(
      width: double.infinity,
      padding: EdgeInsetsDirectional.all(18.r),
      decoration: BoxDecoration(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(24.r),
        border: Border.all(
          color: topPick ? colors.primary.main : colors.border.main,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const MasrafyShimmerBox(width: 168, height: 18, radius: 8),
                    Gap(8.h),
                    const MasrafyShimmerBox(width: 120, height: 12, radius: 6),
                  ],
                ),
              ),
            ],
          ),
          Gap(16.h),
          Row(
            children: [
              for (var i = 0; i < 3; i++) ...[
                if (i > 0) Gap(8.w),
                const Expanded(
                  child: MasrafyShimmerBox(height: 64, radius: 14),
                ),
              ],
            ],
          ),
          // Mirrors the max-borrow band, which every real offer carries.
          Gap(8.h),
          const MasrafyShimmerBox(height: 38, radius: 14),
          Gap(16.h),
          const MasrafyShimmerBox(height: 48, radius: 15),
        ],
      ),
    );
  }
}

/// Shown when the profile isn't complete enough to run matching (edge case —
/// the app gates incomplete profiles before Home). Routes back to finish it.
class _ResultsProfileGate extends StatelessWidget {
  const _ResultsProfileGate({required this.onComplete});

  final VoidCallback onComplete;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return MasrafyNoItemsState(
      icon: Icons.person_outline_rounded,
      title: l.results_profile_title,
      body: l.results_profile_body,
      actionLabel: l.results_profile_action,
      onAction: onComplete,
    );
  }
}
