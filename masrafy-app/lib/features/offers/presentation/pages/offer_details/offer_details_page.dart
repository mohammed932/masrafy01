part of 'offer_details.imports.dart';

/// Offer details — full breakdown for a single match (Fresh). A flat header
/// (back, "{type} Loan", the masked bank, and a save/unsave heart), then the
/// monthly payment as the hero card (fixed-APR pill, count-up figure and the
/// term chip), the repayment breakdown (a principal / interest bar that sweeps
/// in over "you borrow + interest = total you repay"), the National ID status
/// row, "Your request", any further figures, the fees list
/// and the bank's documents — each rising in turn — and the Apply CTA pinned
/// at the bottom. The single route-level widget for this file
/// (Principle XXXVI). Apply proceeds with the offer and lands on Applications;
/// the heart bookmarks/removes it in place (POST/DELETE saved-offers) with a
/// toast and no navigation — both backend-wired for real offers
/// (`offer.applicationId`/`offer.bankOfferId` set), while placeholder views
/// (saved-offer / past-application / mock) get an inert Apply and no heart.
///
/// Two ways in:
///  - [applicationId] set — an application the customer already proceeded with
///    (the Applications screen's "View offer"). The offer is FETCHED on open
///    (`GET /api/v1/applications/:id`, shimmer per Principle XXXIV) rather than
///    reopened from the row the list was drawn from: the bank decision, the
///    saved/heart flag and the offer's very existence all move without the
///    client hearing about it, and this is the screen that acts on them.
///  - [offer] + [summary] set — the live apply flow (already fresh: the results
///    screen just ran `/apply`) and the placeholder views (saved offer / mock).
@RoutePage()
class OfferDetailsPage extends StatelessWidget {
  const OfferDetailsPage({
    super.key,
    this.applicationId,
    this.offer,
    this.summary,
  }) : assert(
          applicationId != null || (offer != null && summary != null),
          'OfferDetailsPage needs an applicationId to fetch, or an offer + '
          'summary to render.',
        );

  /// Fetch key. When set, [offer] and [summary] are not read at all — the
  /// screen loads its own data.
  final String? applicationId;

  final MatchOffer? offer;
  final MatchResultsArgs? summary;

  @override
  Widget build(BuildContext context) {
    final id = applicationId;
    if (id != null) {
      return BlocProvider<ApplicationOfferCubit>(
        create: (_) => getIt<ApplicationOfferCubit>()..load(id),
        child: _FetchedOfferDetails(applicationId: id),
      );
    }
    return _OfferDetailsView(offer: offer!, summary: summary!);
  }
}

/// Resolves an [ApplicationOfferCubit] read into the real screen: shimmer while
/// the offer is in flight, a retryable error state if it never arrives, and
/// [_OfferDetailsView] on the fetched data.
class _FetchedOfferDetails extends StatelessWidget {
  const _FetchedOfferDetails({required this.applicationId});

  final String applicationId;

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<ApplicationOfferCubit, ApplicationOfferState>(
      builder: (ctx, state) {
        if (state.isLoading) return const _OfferDetailsShimmer();
        final offer = state.offer;
        final summary = state.summary;
        if (state.isError || offer == null || summary == null) {
          return _OfferDetailsErrorState(
            onRetry: () =>
                ctx.read<ApplicationOfferCubit>().load(applicationId),
          );
        }
        return _OfferDetailsView(offer: offer, summary: summary);
      },
    );
  }
}

/// The screen itself, on data that is already resolved — fetched by
/// [_FetchedOfferDetails] or handed in by the caller.
class _OfferDetailsView extends StatelessWidget {
  const _OfferDetailsView({required this.offer, required this.summary});

  final MatchOffer offer;
  final MatchResultsArgs summary;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final l = AppLocalizations.of(context);
    final typeLabel = loanTypeLabel(l, summary.loanTypeKey);
    final title = l.offer_title(typeLabel);
    // The MASKED bank, the same letter the results card showed (see
    // MasrafyPartnerBankHeading) — never the real bank or its program name.
    final subtitle = MasrafyPartnerBankHeading.labelFor(l, offer.rank);
    final grouped = NumberFormat.decimalPattern();

    // A real, not-yet-applied offer is the only case with a live Apply CTA and
    // therefore the only one the National ID document GATE blocks — but every
    // offer belonging to a signed-in customer (saved offer and past application
    // included) must still REPORT the real ID status: those two variants used to
    // print a hardcoded "Pending" over an ID that was already on file. So the
    // status cubit is scoped wider than the gate. Only fixture/mock views (no
    // offer and no application behind them) stay DI-free, so widget tests can
    // pump the page with no container.
    final tracked =
        offer.bankOfferId.isNotEmpty || offer.applicationId.isNotEmpty;

    // What the bank booked, versus what the wizard asked for. They diverge
    // whenever the program ceiling or the debt-burden cap reduced the ask, and
    // the gap is exactly what made this screen unreadable: every figure below
    // (installment, interest, total) is priced on the APPROVED amount.
    // Rounded to the pound before comparing — a sub-EGP delta is fee rounding,
    // not a reduction worth a second row.
    final approvedAmount = offer.offeredPrincipal > 0
        ? offer.offeredPrincipal
        : summary.amount.round();
    final approvedDiffers = approvedAmount != summary.amount.round();

    // Fee lines come from the engine's own breakdown. They used to be hardcoded
    // literals ("1% (EGP 1,500)", "12.5% / year") that contradicted the
    // installment printed inches above them; a fee with no figure is now simply
    // not listed rather than invented.
    // The figure alone, so a line that is not an EGP one-off can format it its own way.
    double? feeAmountRaw(String key) {
      final raw = offer.feesBreakdown?[key];
      final value = raw is num ? raw.toDouble() : double.tryParse('$raw');
      if (value == null || value <= 0) return null;
      return value;
    }

    String? feeAmount(String key) {
      final value = feeAmountRaw(key);
      if (value == null) return null;
      return l.offer_fee_egp(grouped.format(value));
    }

    // COMPREHENSIVE COVER ON THE CAR, when the programme demands it at this deposit.
    //
    // TWO rows and not one. A single line cannot honestly carry both figures: the premium is
    // what the customer pays each policy year and the total is what cover costs over the
    // whole loan, and collapsing them would make one of the two read as the other — the
    // difference between 20,000 and 100,000 on the operator's own worked example.
    //
    // Read straight off the engine's breakdown like every fee above, so a programme that
    // demands no cover renders exactly what it renders today: `feeAmount` already drops a
    // line whose figure is null or zero, and `carInsuranceYears` is absent with it.
    final carInsuranceYears = offer.feesBreakdown?['carInsuranceYears'];
    final carInsuranceAnnual = feeAmountRaw('carInsuranceAnnualEGP');

    final isMortgage = summary.loanTypeKey == 'mortgage';

    final feeRows = <OfferFeeRow>[
      // v37.14.0 — a mortgage quotes no fees (the client's calculator adds
      // none, and the offer says so under it), so it lists only a fee the
      // engine actually priced — never the generic admin-fee line, and never
      // a 0. With none, the whole "Fees & charges" section steps aside.
      if (!isMortgage)
        (
          label: l.offer_admin_fees,
          value: feeAmount('adminFeeEGP') ?? l.offer_admin_fees_value,
          valueColor: colors.warning.text,
        )
      else if (feeAmount('adminFeeEGP') case final amount?)
        (
          label: l.offer_admin_fees,
          value: amount,
          valueColor: colors.warning.text,
        ),
      if (feeAmount('stampDutyEGP') case final amount?)
        (
          label: l.offer_stamp_duty,
          value: amount,
          valueColor: colors.warning.text,
        ),
      if (carInsuranceAnnual != null) ...[
        (
          label: l.offer_car_insurance,
          // Per YEAR, said in the value: a bare amount beside the one-off fees above would
          // be read as one more one-off, and it is the recurrence that makes it large.
          value: l.offer_fee_egp_per_year(grouped.format(carInsuranceAnnual)),
          valueColor: colors.warning.text,
        ),
        if (carInsuranceYears is int)
          if (feeAmount('carInsuranceTotalEGP') case final total?)
            (
              label: l.offer_car_insurance_total(carInsuranceYears),
              value: total,
              valueColor: colors.warning.text,
            ),
      ],
    ];

    // v37.10.1 — a mortgage states its three limits (and the figures beside
    // them) on one card of its own, the client's calculator result; the ratio
    // tiles below then step aside rather than say the same numbers twice.
    final showMortgageLimits =
        isMortgage && OfferMortgageLimitsCard.hasContent(offer);
    final principal = offer.totalLoanPrincipal;
    final rate = _trimRate(offer.ratePct);
    final canApply = !offer.alreadyApplied && offer.applicationId.isNotEmpty;

    // Figures beyond the three the card row carries: what lands in the
    // account and where the offer sits against the debt cap. Only the ones
    // the engine stated are listed. The income ceiling is NOT a tile here:
    // beside the offer it read as a second, bigger offer (and on a car loan
    // it can never be taken); the headroom note below says it in words.
    final moreTiles = <Widget>[
      // The one number on this screen the customer can actually spend: the
      // booked principal minus the fees financed into it.
      // On a mortgage with no fees financed in, it is the loan amount again
      // under an "after fees" caption — said once, in "Your request", instead.
      if (offer.cashReceived != null &&
          !(isMortgage && offer.cashReceived == approvedAmount))
        OfferStatTile(
          label: l.offer_cash_received,
          value: grouped.format(offer.cashReceived),
          caption: l.offer_cash_received_caption,
          valueColor: colors.success.text,
          icon: Icons.account_balance_wallet_outlined,
        ),
      if (offer.dbrPct != null && !showMortgageLimits)
        OfferStatTile(
          label: l.offer_dbr,
          value: '${_trimRate(offer.dbrPct!)}%',
          caption: l.offer_dbr_caption,
          valueColor: colors.warning.text,
        ),
      // v37.10.0 — this loan's own installment against the income, where the
      // bank limits it (a mortgage's 40%): the second of the two limits the
      // bank checks, beside the debt burden above.
      if (offer.installmentPct != null &&
          offer.installmentCapPct != null &&
          !showMortgageLimits)
        OfferStatTile(
          label: l.offer_installment_share,
          value: '${_trimRate(offer.installmentPct!)}%',
          caption: l.offer_installment_share_caption(
            _trimRate(offer.installmentCapPct!),
          ),
          valueColor: colors.warning.text,
        ),
    ];

    var beat = 0;
    Widget rise(Widget child) => MasrafyStaggerIn(index: beat++, child: child);

    final scroll = ListView(
      physics: const BouncingScrollPhysics(
        parent: AlwaysScrollableScrollPhysics(),
      ),
      padding: EdgeInsetsDirectional.fromSTEB(
        MasrafyFresh.screenEdge,
        8.h,
        MasrafyFresh.screenEdge,
        24.h,
      ),
      children: [
        rise(
          _PaymentHero(
            monthly: offer.monthly,
            rate: rate,
            termMonths: offer.termMonths,
          ),
        ),
        Gap(12.h),
        rise(
          _RepaymentBreakdown(
            principal: principal,
            interest: offer.totalInterest,
            total: offer.totalLoan,
            termMonths: offer.termMonths,
          ),
        ),
        Gap(12.h),
        rise(_NationalIdRow(tracked: tracked)),
        if (offer.hasUnusedHeadroom) ...[
          Gap(12.h),
          rise(_Note(text: l.offer_headroom_hint)),
        ],
        if (showMortgageLimits) ...[
          Gap(24.h),
          rise(
            _Section(
              title: l.offer_mortgage_limits,
              child: OfferMortgageLimitsCard(offer: offer),
            ),
          ),
        ],
        Gap(24.h),
        rise(
          _Section(
            title: l.offer_your_request,
            child: MatchSummaryCard(
              rows: [
                (label: l.results_loan_type, value: typeLabel),
                // The ask and the offer are two different numbers whenever
                // the program ceiling or the debt-burden cap bit. Printing only
                // the ask put "EGP 1,000,000" directly above an installment
                // that priced 494,280.
                if (approvedDiffers)
                  (
                    label: l.results_requested,
                    value: l.results_amount_egp(grouped.format(summary.amount)),
                  ),
                (
                  label: approvedDiffers
                      ? l.results_approved_amount
                      : l.results_amount,
                  value: l.results_amount_egp(grouped.format(approvedAmount)),
                ),
                (
                  label: l.results_duration,
                  value: l.results_months(offer.termMonths),
                ),
              ],
            ),
          ),
        ),
        if (moreTiles.isNotEmpty) ...[
          Gap(24.h),
          rise(
            _Section(
              title: l.offer_more_figures,
              child: _StatGrid(tiles: moreTiles),
            ),
          ),
        ],
        if (feeRows.isNotEmpty) ...[
          Gap(24.h),
          rise(
            _Section(
              title: l.offer_fees_title,
              child: OfferFeesCard(rows: feeRows),
            ),
          ),
        ],
        if (offer.requiredDocuments.isNotEmpty ||
            offer.optionalDocuments.isNotEmpty) ...[
          Gap(24.h),
          rise(OfferRequiredDocumentsCard(
            documentKeys: offer.requiredDocuments,
            optionalKeys: offer.optionalDocuments,
          )),
        ],
        // v37.10.0 — the client's mortgage calculator says it under every
        // result: these figures are an estimate, and the bank decides. Worded
        // as the spec words it (v37.14.0): no fees or insurance are in them.
        if (isMortgage) ...[
          Gap(16.h),
          Text(
            l.disclaimer_mortgage_estimate,
            textAlign: TextAlign.center,
            style: MasrafyTextTheme.of(context).caption.copyWith(
                  color: colors.text.secondary,
                ),
          ),
        ],
      ],
    );

    // Already-applied offers (opened from the Applications screen, or saved
    // from an application that has already proceeded) can't be re-applied, so
    // they get no CTA at all. Every offer with an application behind it
    // proceeds via select-offer — fresh results and saved offers alike. One
    // with no application (a mock preview) has nothing to proceed on, so the
    // CTA is not shown rather than faked; that also keeps DI untouched for
    // widget tests that pump this page directly.
    final Widget? applyBar = !canApply
        ? null
        : BlocProvider<SelectOfferCubit>(
            create: (_) => getIt<SelectOfferCubit>(),
            child: BlocConsumer<SelectOfferCubit, SelectOfferState>(
              listener: (ctx, state) {
                if (state.isSuccess) {
                  MasrafyToast.success(ctx, l.offer_proceed_success);
                  // One-way gate: the backend blocks re-selecting once
                  // proceeded, so clear the now-stale wizard/results/details
                  // stack.
                  ctx.router.replaceAll([
                    MainShellRoute(),
                    const PreviousApplicationsRoute(),
                  ]);
                } else if (state.alreadyProceeded) {
                  // A second tap after the first one landed: the server keeps
                  // the first selection, so say so and leave for the
                  // applications list, not an error.
                  MasrafyToast.success(ctx, l.offer_already_proceeded);
                  ctx.router.replaceAll([
                    MainShellRoute(),
                    const PreviousApplicationsRoute(),
                  ]);
                } else if (state.needsDocuments) {
                  // Server-side half of the document gate — reached only when
                  // the local pre-check couldn't answer (status still loading,
                  // or the read failed). Same warning, same destination, so
                  // the two can't drift. The documents were collected before
                  // this select.
                  _promptForNationalId(ctx, thenDocuments: false);
                } else if (state.needsProfile) {
                  ctx.router.push(CompleteProfileRoute());
                } else if (state.isError) {
                  MasrafyToast.error(ctx, l.offer_proceed_error);
                }
              },
              builder: (ctx, state) {
                // v37.14.0 — the contact consent sits above the button that
                // SENDS the application. With papers to upload that is the
                // documents screen's Send, which asks for it there; without,
                // it is this Apply, which waits on the tick.
                final asksConsent = !_needsUpload;
                final canTap = !state.isLoading &&
                    (!asksConsent || state.contactConsent);
                return Padding(
                  padding: EdgeInsetsDirectional.fromSTEB(
                    MasrafyFresh.screenEdge,
                    asksConsent ? 0 : 8.h,
                    MasrafyFresh.screenEdge,
                    12.h,
                  ),
                  child: SafeArea(
                    top: false,
                    maintainBottomViewPadding: true,
                    child: MasrafyStaggerIn(
                      index: 4,
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (asksConsent) ...[
                            MasrafyCheckboxTile(
                              label: l.offer_contact_consent,
                              value: state.contactConsent,
                              showDivider: false,
                              onChanged: ctx
                                  .read<SelectOfferCubit>()
                                  .setContactConsent,
                            ),
                            Gap(6.h),
                          ],
                          MasrafyGradientButton(
                            label: l.offer_apply,
                            isLoading: state.isLoading,
                            onPressed: canTap ? () => _apply(ctx) : null,
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          );

    final scaffold = Scaffold(
      backgroundColor: colors.bg.layout,
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            MasrafyBackTitleHeader(
              title: title,
              subtitle: subtitle,
              onBack: () => context.router.maybePop(),
              // Only real offers (with a bankOfferId) can be saved, so
              // placeholder views get no heart.
              action: offer.bankOfferId.isEmpty
                  ? null
                  : BlocBuilder<SaveOfferCubit, SaveOfferState>(
                      builder: (ctx, state) => _HeartAction(
                        isSaved: state.isSaved,
                        isLoading: state.isBusy,
                        onTap: () {
                          final cubit = ctx.read<SaveOfferCubit>();
                          if (state.isSaved) {
                            cubit.remove(offer.bankOfferId);
                          } else {
                            cubit.save(offer.bankOfferId);
                          }
                        },
                      ),
                    ),
            ),
            Expanded(child: scroll),
          ],
        ),
      ),
      bottomNavigationBar: applyBar,
    );

    // Only a REAL offer can be saved, and the heart action above is already
    // hidden without a `bankOfferId`. So placeholder views (mock previews,
    // saved-offer / past-application summaries) get the page with no save
    // machinery at all, rather than a cubit that can never be used.
    final Widget saveScoped = offer.bankOfferId.isEmpty
        ? scaffold
        : BlocProvider<SaveOfferCubit>(
            create: (_) => getIt<SaveOfferCubit>()..check(offer.bankOfferId),
            child: BlocListener<SaveOfferCubit, SaveOfferState>(
              listener: (ctx, state) {
                if (state.isSuccess) {
                  MasrafyToast.success(
                    ctx,
                    state.isSaved
                        ? l.offer_save_success
                        : l.offer_removed_success,
                  );
                } else if (state.isError) {
                  MasrafyToast.error(
                    ctx,
                    state.isSaved ? l.offer_remove_error : l.offer_save_error,
                  );
                }
              },
              child: scaffold,
            ),
          );

    // Document-gate pre-check (Constitution v9.1.0). Read on open so the
    // National ID row reports the truth instead of a fixed "Pending", and so
    // the Apply tap can warn locally rather than spend a select-offer call the
    // backend would only reject. Scoped ABOVE the Scaffold so the pinned Apply
    // bar reads it too; `tracked` is a superset of "can apply".
    return tracked
        ? BlocProvider<NationalIdStatusCubit>(
            create: (_) => getIt<NationalIdStatusCubit>()..load(),
            child: saveScoped,
          )
        : saveScoped;
  }

  /// Warns before the National ID gate takes the user off this screen, then —
  /// on confirm — collects the missing sides and resumes the apply. Both the
  /// local pre-check and the server's `NATIONAL_ID_REQUIRED` land here.
  Future<void> _promptForNationalId(
    BuildContext context, {
    bool thenDocuments = true,
  }) async {
    final l = AppLocalizations.of(context);
    final id = context.read<NationalIdStatusCubit>().state;
    final confirmed = await MasrafyDocumentsRequiredDialog.show(
      context,
      title: l.offer_national_id_required_title,
      message: l.offer_national_id_required_body,
      // Naming the two sides turns "something is missing" into "the back is
      // missing" — the user leaves this dialog knowing what they're going to do.
      documents: [
        (label: l.signup_id_front, uploaded: id.frontUploaded),
        (label: l.signup_id_back, uploaded: id.backUploaded),
      ],
      cancelLabel: l.common_cancel,
      confirmLabel: l.offer_national_id_required_cta,
    );
    // Declining keeps the user on the offer with nothing sent — the CTA stays
    // tappable, so this is a pause, not a dead end.
    if (!confirmed || !context.mounted) return;
    final done = await context.router.push<bool>(const ApplyDocumentsRoute());
    if (!context.mounted) return;
    // Re-read either way: the user may have uploaded one side and backed out,
    // and the tile must not keep claiming otherwise.
    context.read<NationalIdStatusCubit>().load();
    if (done != true) return;
    if (thenDocuments) {
      await _collectDocumentsThenSelect(context);
    } else {
      context
          .read<SelectOfferCubit>()
          .select(offer.applicationId, offer.bankOfferId);
    }
  }

  /// Apply tap. Only a KNOWN-incomplete National ID blocks: a status still
  /// loading (or whose read failed) falls through to the server, which is the
  /// authority on the gate — an offline user whose ID is already on file must
  /// still be able to proceed.
  void _apply(BuildContext context) {
    if (context.read<NationalIdStatusCubit>().state.blocksApply) {
      _promptForNationalId(context);
      return;
    }
    _collectDocumentsThenSelect(context);
  }

  /// The bank's own papers come next: every document the offer lists (the
  /// National ID aside — it lives on the profile) is offered for upload against
  /// the application before it is sent; the required ones must be in, the
  /// optional ones may be skipped. Backing out of that screen sends nothing;
  /// an offer that lists no other paper goes straight on.
  Future<void> _collectDocumentsThenSelect(BuildContext context) async {
    if (_needsUpload) {
      final done = await context.router.push<bool>(
        OfferDocumentsRoute(
          applicationId: offer.applicationId,
          // Masked like every offer screen (MasrafyPartnerBankHeading): the
          // real bank is not named before the application goes through us.
          bankLabel: MasrafyPartnerBankHeading.labelFor(
            AppLocalizations.of(context),
            offer.rank,
          ),
          requiredDocuments: offer.requiredDocuments,
          optionalDocuments: offer.optionalDocuments,
        ),
      );
      if (done != true || !context.mounted) return;
      // Its Send is enabled only with the contact consent ticked, so `true`
      // means the customer agreed there.
      context.read<SelectOfferCubit>().setContactConsent(true);
    }
    context
        .read<SelectOfferCubit>()
        .select(offer.applicationId, offer.bankOfferId);
  }

  /// The offer lists a paper beyond the National ID (which lives on the
  /// profile), so the documents screen comes before the application is sent.
  bool get _needsUpload =>
      [...offer.requiredDocuments, ...offer.optionalDocuments]
          .any((key) => !kProfileHeldDocumentKeys.contains(key));

  /// 9.5 → "9.5", 10.0 → "10".
  static String _trimRate(double rate) => rate == rate.truncateToDouble()
      ? rate.truncate().toString()
      : rate.toString();
}

/// The monthly payment as the screen's hero: a blue-tinted card with the
/// fixed-APR pill, the figure counting up to the server's exact number, and
/// the term it runs for as a chip under it.
class _PaymentHero extends StatelessWidget {
  const _PaymentHero({
    required this.monthly,
    required this.rate,
    required this.termMonths,
  });

  final int monthly;
  final String rate;
  final int termMonths;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final grouped = NumberFormat.decimalPattern();

    return Container(
      padding: EdgeInsetsDirectional.fromSTEB(22.w, 22.h, 22.w, 22.h),
      decoration: MasrafyFresh.card(
        colors,
        radius: 26.r,
        color: colors.primary.bg,
        borderColor: colors.primary.border,
      ).copyWith(boxShadow: MasrafyFresh.shadow(colors, lifted: true)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  l.offer_monthly_payment,
                  style: text.bodySmall.bold().copyWith(
                        fontSize: 13.sp,
                        color: colors.text.label,
                      ),
                ),
              ),
              Gap(8.w),
              Container(
                padding: EdgeInsetsDirectional.symmetric(
                  horizontal: 10.w,
                  vertical: 5.h,
                ),
                decoration: BoxDecoration(
                  color: colors.primary.main,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  l.offer_apr_pill(rate),
                  style: text.caption.bold().copyWith(
                        fontSize: 12.sp,
                        color: colors.white,
                      ),
                ),
              ),
            ],
          ),
          Gap(16.h),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: AlignmentDirectional.centerStart,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.baseline,
              textBaseline: TextBaseline.alphabetic,
              children: [
                Text(
                  l.offer_currency,
                  style: text.heading5.bold().copyWith(
                        fontSize: 18.sp,
                        color: colors.text.secondary,
                      ),
                ),
                Gap(8.w),
                MasrafyCountUp(
                  value: monthly,
                  format: grouped.format,
                  style: text.display.copyWith(
                    fontSize: 44.sp,
                    height: 1,
                    letterSpacing: -1.32.sp,
                    color: colors.text.heading,
                  ),
                ),
              ],
            ),
          ),
          Gap(16.h),
          _TermChip(label: l.offer_term_chip(termMonths)),
        ],
      ),
    );
  }
}

/// "for 12 months" — the term as a white pill on the hero, a calendar glyph
/// in the brand blue before it.
class _TermChip extends StatelessWidget {
  const _TermChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    return Container(
      constraints: BoxConstraints(minHeight: 30.h),
      padding: EdgeInsetsDirectional.symmetric(horizontal: 12.w, vertical: 5.h),
      decoration: BoxDecoration(
        color: colors.bg.container,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: colors.primary.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            Icons.calendar_today_outlined,
            size: 15.r,
            color: colors.primary.main,
          ),
          Gap(6.w),
          Flexible(
            child: Text(
              label,
              style: text.bodySmall.bold().copyWith(
                    fontSize: 13.sp,
                    color: colors.text.heading,
                  ),
            ),
          ),
        ],
      ),
    );
  }
}

/// What the monthly payment adds up to, as a sum the customer can check: a
/// bar that sweeps in to show how much of the repayment is the loan and how
/// much is interest, then "you borrow" + "interest over N months" = "total
/// you repay". Every figure is the server's own — the total is never
/// re-added here.
class _RepaymentBreakdown extends StatelessWidget {
  const _RepaymentBreakdown({
    required this.principal,
    required this.interest,
    required this.total,
    required this.termMonths,
  });

  final int principal;
  final int interest;
  final int total;
  final int termMonths;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final grouped = NumberFormat.decimalPattern();
    final whole = principal + interest;
    final share = whole > 0 ? (principal / whole).clamp(0.0, 1.0) : 1.0;
    final reduce = MasrafyFresh.reduceMotion(context);
    const tabular = [FontFeature.tabularFigures()];

    return Container(
      padding: EdgeInsetsDirectional.all(16.r),
      decoration: MasrafyFresh.card(colors, radius: 20.r),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ExcludeSemantics(
            child: TweenAnimationBuilder<double>(
              tween: Tween<double>(begin: reduce ? 1 : 0, end: 1),
              duration: const Duration(milliseconds: 900),
              curve: MasrafyFresh.ease,
              builder: (_, t, __) => LayoutBuilder(
                builder: (_, c) {
                  Widget bar(double width, Color color) => Container(
                        width: width,
                        height: 8.h,
                        decoration: BoxDecoration(
                          color: color,
                          borderRadius: BorderRadius.circular(999),
                        ),
                      );
                  // An interest-free offer is all loan: one bar, no gap.
                  if (interest <= 0) {
                    return Row(
                      children: [bar(c.maxWidth * t, colors.primary.main)],
                    );
                  }
                  final gap = 3.w;
                  final avail = c.maxWidth - gap;
                  return Row(
                    children: [
                      bar(avail * share * t, colors.primary.main),
                      SizedBox(width: gap),
                      bar(avail * (1 - share) * t, colors.warning.main),
                    ],
                  );
                },
              ),
            ),
          ),
          Gap(14.h),
          _BreakdownLine(
            dot: colors.primary.main,
            label: l.offer_you_borrow,
            value: principal,
            format: grouped.format,
            style: text.body.bold().copyWith(
                  fontSize: 14.sp,
                  color: colors.text.heading,
                  fontFeatures: tabular,
                ),
          ),
          Gap(10.h),
          _BreakdownLine(
            dot: colors.warning.main,
            label: l.offer_interest_over(termMonths),
            value: interest,
            format: grouped.format,
            style: text.body.bold().copyWith(
                  fontSize: 14.sp,
                  color: colors.warning.text,
                  fontFeatures: tabular,
                ),
          ),
          Gap(12.h),
          Divider(height: 1, thickness: 1, color: colors.border.split),
          Gap(12.h),
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Expanded(
                child: Text(
                  l.offer_total_you_repay,
                  style: text.body.extraBold().copyWith(
                        fontSize: 15.sp,
                        color: colors.text.heading,
                      ),
                ),
              ),
              Gap(10.w),
              MasrafyCountUp(
                value: total,
                format: (n) => l.results_amount_egp(grouped.format(n)),
                style: text.heading5.extraBold().copyWith(
                      fontSize: 18.sp,
                      height: 1.2,
                      color: colors.success.text,
                      fontFeatures: tabular,
                    ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// One addend of the breakdown: a dot in the bar's hue, what it is, and the
/// figure counting up at the line's end.
class _BreakdownLine extends StatelessWidget {
  const _BreakdownLine({
    required this.dot,
    required this.label,
    required this.value,
    required this.format,
    required this.style,
  });

  final Color dot;
  final String label;
  final int value;
  final String Function(int) format;
  final TextStyle style;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    return Row(
      children: [
        Container(
          width: 10.r,
          height: 10.r,
          decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
        ),
        Gap(10.w),
        Expanded(
          child: Text(
            label,
            style: text.body.copyWith(
              fontSize: 14.sp,
              color: colors.text.label,
            ),
          ),
        ),
        Gap(10.w),
        MasrafyCountUp(value: value, format: format, style: style),
      ],
    );
  }
}

/// An uppercase eyebrow over a block ("FEES AND CHARGES").
class _Section extends StatelessWidget {
  const _Section({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          title.toUpperCase(),
          style: text.eyebrow.copyWith(color: colors.text.tertiary),
        ),
        Gap(10.h),
        child,
      ],
    );
  }
}

/// A short green note under the figures ("You asked for less than you
/// qualify for.").
class _Note extends StatelessWidget {
  const _Note({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final style = MasrafyTextTheme.of(context);
    return Container(
      padding: EdgeInsetsDirectional.fromSTEB(14.w, 12.h, 14.w, 12.h),
      decoration: BoxDecoration(
        color: colors.success.bg,
        borderRadius: BorderRadius.circular(MasrafyFresh.radiusIcon),
        border: Border.all(color: colors.success.border),
      ),
      child: Row(
        children: [
          Icon(Icons.trending_up_rounded, size: 18.r, color: colors.success.text),
          Gap(10.w),
          Expanded(
            child: Text(
              text,
              style: style.bodySmall.semiBold().copyWith(
                    color: colors.success.text,
                  ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Shape-matched skeleton for the fetched variant (Principle XXXIV): the same
/// header row, then the payment hero / repayment breakdown / National ID row / fees
/// blocks the loaded screen draws.
class _OfferDetailsShimmer extends StatelessWidget {
  const _OfferDetailsShimmer();

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return Scaffold(
      backgroundColor: colors.bg.layout,
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const _OfferDetailsLoadingHeader(),
            Expanded(
              child: SingleChildScrollView(
                physics: const NeverScrollableScrollPhysics(),
                padding: EdgeInsetsDirectional.fromSTEB(
                  MasrafyFresh.screenEdge,
                  8.h,
                  MasrafyFresh.screenEdge,
                  24.h,
                ),
                child: MasrafyShimmer(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Payment hero.
                      const MasrafyShimmerBox(height: 196, radius: 26),
                      Gap(12.h),
                      // Borrow + interest = total you repay.
                      const MasrafyShimmerBox(height: 156, radius: 20),
                      Gap(12.h),
                      // National ID row.
                      const MasrafyShimmerBox(height: 72, radius: 20),
                      Gap(24.h),
                      const MasrafyShimmerBox(width: 110, height: 12, radius: 6),
                      Gap(10.h),
                      const MasrafyShimmerBox(height: 150, radius: 20),
                      Gap(24.h),
                      const MasrafyShimmerBox(width: 130, height: 12, radius: 6),
                      Gap(10.h),
                      const MasrafyShimmerBox(height: 150, radius: 20),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The offer read failed — retryable, and the back button still works, so a
/// failed fetch is a pause rather than a dead end.
class _OfferDetailsErrorState extends StatelessWidget {
  const _OfferDetailsErrorState({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    return Scaffold(
      backgroundColor: colors.bg.layout,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const _OfferDetailsLoadingHeader(shimmerTitle: false),
            Expanded(child: MasrafyFetchErrorState(onRetry: onRetry)),
          ],
        ),
      ),
    );
  }
}

/// The header row with nothing in it yet: a working back button and, while
/// loading, a placeholder bar where the "{type} Loan" title lands. Shared by
/// the shimmer and the error state so a failed load doesn't jump to a
/// different header.
class _OfferDetailsLoadingHeader extends StatelessWidget {
  const _OfferDetailsLoadingHeader({this.shimmerTitle = true});

  final bool shimmerTitle;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Padding(
      padding: EdgeInsetsDirectional.fromSTEB(
        MasrafyFresh.screenEdge,
        16.h,
        MasrafyFresh.screenEdge,
        8.h,
      ),
      child: Row(
        children: [
          MasrafySquareIconButton.back(
            onTap: () => context.router.maybePop(),
            semanticLabel: l.common_back,
          ),
          if (shimmerTitle) ...[
            Gap(14.w),
            const MasrafyShimmer(
              child: MasrafyShimmerBox(width: 160, height: 22, radius: 8),
            ),
          ],
        ],
      ),
    );
  }
}

/// National ID document status, as its own row: a tinted person tile, what
/// the bank is waiting for, and a Pending / Uploaded chip. [tracked] is true
/// for any offer of a signed-in customer — new match, saved offer, or past
/// application alike — since all three can read the real status. It is false
/// only for fixture/mock views, which have no status cubit above them and keep
/// the neutral "Pending".
class _NationalIdRow extends StatelessWidget {
  const _NationalIdRow({required this.tracked});

  final bool tracked;

  @override
  Widget build(BuildContext context) {
    if (!tracked) return const _NationalIdRowBody(ready: false);
    return BlocBuilder<NationalIdStatusCubit, NationalIdStatusState>(
      // Unknown reads as pending: it is the status quo, and it never promises
      // the gate is clear when nobody has checked.
      builder: (_, state) => _NationalIdRowBody(ready: state.isReady),
    );
  }
}

class _NationalIdRowBody extends StatelessWidget {
  const _NationalIdRowBody({required this.ready});

  final bool ready;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final text = MasrafyTextTheme.of(context);
    final l = AppLocalizations.of(context);
    final hue = ready ? colors.success : colors.warning;

    return Container(
      padding: EdgeInsetsDirectional.fromSTEB(14.w, 14.h, 14.w, 14.h),
      decoration: MasrafyFresh.card(colors, radius: 20.r),
      child: Row(
        children: [
          AnimatedContainer(
            duration: MasrafyFresh.medium,
            width: 44.r,
            height: 44.r,
            decoration: BoxDecoration(
              color: MasrafyFresh.tint(hue.main, alpha: 0.14),
              borderRadius: BorderRadius.circular(MasrafyFresh.radiusIcon),
            ),
            child: Icon(
              ready ? Icons.badge_rounded : Icons.person_outline_rounded,
              size: 22.r,
              color: hue.text,
            ),
          ),
          Gap(14.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  l.offer_national_id,
                  style: text.bodyLarge.bold().copyWith(
                        color: colors.text.heading,
                      ),
                ),
                Gap(2.h),
                Text(
                  ready ? l.offer_national_id_ready : l.offer_national_id_waiting,
                  style: text.bodySmall.copyWith(
                    fontSize: 13.sp,
                    color: colors.text.secondary,
                  ),
                ),
              ],
            ),
          ),
          Gap(8.w),
          AnimatedSwitcher(
            duration: MasrafyFresh.medium,
            transitionBuilder: (child, a) =>
                ScaleTransition(scale: a, child: child),
            child: Container(
              key: ValueKey(ready),
              padding:
                  EdgeInsetsDirectional.symmetric(horizontal: 12.w, vertical: 6.h),
              decoration: BoxDecoration(
                color: MasrafyFresh.tint(hue.main, alpha: 0.14),
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                ready ? l.offer_national_id_uploaded : l.offer_national_id_pending,
                style: text.caption.extraBold().copyWith(
                      fontSize: 12.sp,
                      color: hue.text,
                    ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// 2-column grid of the further figures, built from a flat list of tiles.
class _StatGrid extends StatelessWidget {
  const _StatGrid({required this.tiles});

  final List<Widget> tiles;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    for (int i = 0; i < tiles.length; i += 2) {
      if (i > 0) rows.add(Gap(10.h));
      rows.add(
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(child: tiles[i]),
              Gap(10.w),
              Expanded(
                child: i + 1 < tiles.length
                    ? tiles[i + 1]
                    : const SizedBox.shrink(),
              ),
            ],
          ),
        ),
      );
    }
    return Column(children: rows);
  }
}

/// The save heart in the header — a red-washed glass button when the offer is
/// saved, a plain one when not, a spinner while the save/remove call is in
/// flight. Mirrors the back button on the opposite side.
class _HeartAction extends StatelessWidget {
  const _HeartAction({
    required this.isSaved,
    required this.isLoading,
    required this.onTap,
  });

  final bool isSaved;
  final bool isLoading;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = MasrafyColorTheme.of(context);
    final l = AppLocalizations.of(context);
    if (isLoading) {
      return Container(
        width: MasrafyFresh.iconButton,
        height: MasrafyFresh.iconButton,
        padding: EdgeInsets.all(13.r),
        decoration: MasrafyFresh.card(colors, radius: MasrafyFresh.radiusIcon),
        child: CircularProgressIndicator(
          strokeWidth: 2,
          valueColor: AlwaysStoppedAnimation<Color>(colors.error.main),
        ),
      );
    }
    return MasrafySquareIconButton(
      icon: isSaved ? Icons.favorite_rounded : Icons.favorite_border_rounded,
      color: isSaved ? colors.error.main : colors.text.heading,
      tinted: isSaved,
      semanticLabel: isSaved ? l.saved_offers_unsave : l.offer_save,
      onTap: onTap,
    );
  }
}
