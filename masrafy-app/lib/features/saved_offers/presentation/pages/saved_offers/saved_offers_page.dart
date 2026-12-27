part of 'saved_offers.imports.dart';

/// Saved Offers — the customer's bookmarked matches (Figma `4088:153`). A plain
/// back-title header over a scrolling list of [SavedOfferCard]s. Serves both as
/// the My Loans tab of `MainShellPage` (`fromTab: true` — the shell owns the
/// nav) and as a pushed screen from Account ▸ Saved Offers. The single
/// route-level widget for this file (Principle XXXVI). Backend-wired: loads via
/// [SavedOffersCubit] (shimmer while loading, Principle XXXIV) and removes
/// (unsaves) optimistically.
@RoutePage()
class SavedOffersPage extends StatelessWidget {
  const SavedOffersPage({super.key, this.fromTab = false});

  /// `true` when rendered as the My Loans bottom-nav tab (a tab root with
  /// nothing to pop) — hides the header back chip and the local nav bar, and
  /// refetches whenever the tab is re-selected. `false` when pushed from the
  /// Account ▸ Saved Offers row, where back is meaningful.
  final bool fromTab;

  @override
  Widget build(BuildContext context) {
    return BlocProvider<SavedOffersCubit>(
      create: (_) => getIt<SavedOffersCubit>()..load(),
      child: _SavedOffersView(fromTab: fromTab),
    );
  }
}

class _SavedOffersView extends StatefulWidget {
  const _SavedOffersView({required this.fromTab});

  final bool fromTab;

  @override
  State<_SavedOffersView> createState() => _SavedOffersViewState();
}

class _SavedOffersViewState extends State<_SavedOffersView> {
  @override
  void initState() {
    super.initState();
    // As a tab the page stays mounted, so nothing would refetch after the user
    // saves or unsaves an offer elsewhere — re-selecting the tab reloads.
    if (widget.fromTab) mainShellTab.addListener(_reloadOnTabSelected);
  }

  @override
  void dispose() {
    if (widget.fromTab) mainShellTab.removeListener(_reloadOnTabSelected);
    super.dispose();
  }

  void _reloadOnTabSelected() {
    if (!mounted || mainShellTab.value != MasrafyAppNavTab.loans) return;
    context.read<SavedOffersCubit>().refresh();
  }

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final l = AppLocalizations.of(context);

    return Scaffold(
      backgroundColor: colors.bg.layout,
      bottomNavigationBar: widget.fromTab
          ? null
          : const MasrafyShellNavBar(active: MasrafyAppNavTab.loans),
      body: SafeArea(
        bottom: false,
        child: BlocConsumer<SavedOffersCubit, SavedOffersState>(
          listenWhen: (p, c) =>
              p.removeError != c.removeError && c.removeError != null,
          listener: (ctx, state) =>
              MasrafyToast.error(ctx, _removeMessage(l, state.removeError!)),
          builder: (ctx, state) {
            final cubit = ctx.read<SavedOffersCubit>();
            final loaded = !state.isLoading && !state.isError;
            final Widget body;
            if (state.isLoading) {
              body = const _SavedOffersShimmer();
            } else if (state.isError) {
              body = MasrafyFetchErrorState(onRetry: cubit.load);
            } else if (state.isEmpty) {
              body = MasrafyNoItemsState(
                icon: Icons.favorite_border,
                title: l.saved_offers_empty_title,
                body: l.saved_offers_empty_body,
              );
            } else {
              body = ListView(
                physics: const BouncingScrollPhysics(
                  parent: AlwaysScrollableScrollPhysics(),
                ),
                padding: EdgeInsetsDirectional.fromSTEB(
                    MasrafyFresh.screenEdge, 12.h, MasrafyFresh.screenEdge, 24.h),
                children: [
                  for (var i = 0; i < state.offers.length; i++) ...[
                    if (i > 0) Gap(MasrafyFresh.cardGap),
                    MasrafyStaggerIn(
                      key: ValueKey('saved-${state.offers[i].bankOfferId}'),
                      index: i < 6 ? i : 6,
                      child: SavedOfferCard(
                        offer: state.offers[i],
                        productLabel:
                            loanTypeLabel(l, state.offers[i].loanTypeKey),
                        onView: () => _openDetails(ctx, state.offers[i]),
                        onRemove: () =>
                            cubit.remove(state.offers[i].bankOfferId),
                      ),
                    ),
                  ],
                  Gap(16.h),
                  MasrafyStaggerIn(
                    index: state.offers.length < 6 ? state.offers.length : 6,
                    child: const _SavedHint(),
                  ),
                ],
              );
            }

            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                MasrafyBackTitleHeader(
                  title: l.account_row_saved_offers,
                  subtitle: loaded && !state.isEmpty
                      ? l.saved_offers_count(state.offers.length)
                      : null,
                  onBack:
                      widget.fromTab ? null : () => context.router.maybePop(),
                ),
                Expanded(
                  // Loading → list / empty / error cross-fade instead of
                  // swapping in one frame.
                  child: AnimatedSwitcher(
                    duration: MasrafyFresh.medium,
                    child: KeyedSubtree(
                      key: ValueKey(
                        state.isLoading
                            ? 'loading'
                            : state.isError
                                ? 'error'
                                : state.isEmpty
                                    ? 'empty'
                                    : 'list',
                      ),
                      child: body,
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }

  /// Rebuild a [MatchOffer] + [MatchResultsArgs] from the saved entity and reuse
  /// the existing Offer-Details screen.
  void _openDetails(BuildContext context, SavedOfferEntity e) {
    final offer = MatchOffer(
      bankName: e.bankName,
      programFriendlyName: e.programFriendlyName,
      termMonths: e.termMonths,
      ratePct: e.ratePct,
      monthly: e.monthly,
      totalLabel: e.totalLabel,
      totalInterest: e.totalInterest,
      totalLoan: e.totalLoan,
      bankOfferId: e.bankOfferId,
      applicationId: e.applicationId,
      alreadyApplied: e.alreadyApplied,
      isSaved: true,
    );
    final summary = MatchResultsArgs(
      loanTypeKey: e.loanTypeKey,
      amount: e.amount,
      durationMonths: e.termMonths,
      offers: [offer],
    );
    context.router.push(OfferDetailsRoute(offer: offer, summary: summary));
  }

  String _removeMessage(AppLocalizations l, Failure f) {
    switch (f.code) {
      case 'NETWORK_UNREACHABLE':
        return l.error_network;
      default:
        return l.saved_offers_remove_failed;
    }
  }
}

/// Shape-matched loading skeleton — three saved-offer cards (Principle XXXIV).
class _SavedOffersShimmer extends StatelessWidget {
  const _SavedOffersShimmer();

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return MasrafyShimmer(
      child: ListView.separated(
        physics: const NeverScrollableScrollPhysics(),
        padding: EdgeInsetsDirectional.fromSTEB(24.w, 12.h, 24.w, 24.h),
        itemCount: 3,
        separatorBuilder: (_, __) => Gap(16.h),
        itemBuilder: (_, __) => Container(
          padding: EdgeInsetsDirectional.all(17.w),
          decoration: BoxDecoration(
            // Transparent fill: `Shimmer.fromColors` masks every opaque pixel,
            // so a filled card background sweeps as one solid blob and swallows
            // the inner placeholders. Border + boxes only → reads as a card
            // outline loading its content.
            color: Colors.transparent,
            borderRadius: BorderRadius.circular(24.r),
            border: Border.all(color: colors.border.main),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              MasrafyShimmerBox(width: 180, height: 16, radius: 6),
              Gap(8.h),
              MasrafyShimmerBox(width: 120, height: 11, radius: 6),
              Gap(12.h),
              Row(
                children: [
                  Expanded(child: MasrafyShimmerBox(height: 51, radius: 10)),
                  Gap(8.w),
                  Expanded(child: MasrafyShimmerBox(height: 51, radius: 10)),
                  Gap(8.w),
                  Expanded(child: MasrafyShimmerBox(height: 51, radius: 10)),
                ],
              ),
              Gap(12.h),
              Row(
                children: [
                  Expanded(
                    flex: 2,
                    child: MasrafyShimmerBox(height: 42, radius: 10),
                  ),
                  Gap(8.w),
                  Expanded(child: MasrafyShimmerBox(height: 42, radius: 10)),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// "Tap the heart on any offer to keep it here." — a dashed, quiet note under
/// the list, so the screen says how things get onto it.
class _SavedHint extends StatelessWidget {
  const _SavedHint();

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    return CustomPaint(
      painter: _DashedRRectPainter(
        color: colors.fill.main,
        radius: MasrafyFresh.radiusTile,
      ),
      child: Padding(
        padding: EdgeInsetsDirectional.fromSTEB(16.w, 14.h, 16.w, 14.h),
        child: Row(
          children: [
            Icon(
              Icons.favorite_border_rounded,
              size: 18.r,
              color: colors.text.secondary,
            ),
            Gap(10.w),
            Expanded(
              child: Text(
                l.saved_offers_hint,
                style: text.bodySmall.copyWith(
                  fontSize: 13.sp,
                  height: 1.5,
                  color: colors.text.secondary,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DashedRRectPainter extends CustomPainter {
  const _DashedRRectPainter({required this.color, required this.radius});

  final Color color;
  final double radius;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    final path = Path()
      ..addRRect(RRect.fromRectAndRadius(
        Offset.zero & size,
        Radius.circular(radius),
      ));
    const dash = 5.0;
    const gap = 4.0;
    for (final metric in path.computeMetrics()) {
      var d = 0.0;
      while (d < metric.length) {
        canvas.drawPath(metric.extractPath(d, d + dash), paint);
        d += dash + gap;
      }
    }
  }

  @override
  bool shouldRepaint(covariant _DashedRRectPainter old) =>
      old.color != color || old.radius != radius;
}
