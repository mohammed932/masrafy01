import 'package:app/features/matching/data/models/request/apply_request.dart';
import 'package:app/features/matching/domain/entities/apply_result_entity.dart';
import 'package:app/l10n/generated/app_localizations.dart';

/// Route payload for the offers-list + offer-details screens (Figma `2040:1253`,
/// `2040:1402`).
///
/// Dual role:
///  - From a wizard, [request] is set (via [MatchResultsArgs.fromRequest]) and
///    the results screen runs `/api/v1/apply`, rendering the real offers.
///  - As an offer-details `summary` (saved offers / past applications / tests),
///    [request] is null and [offers] is shown as-is.
///
/// The loan summary (type / amount / duration) is always explicit so both roles
/// render the summary card. Root + nested [MatchOffer] live in this one file on
/// purpose (payload co-location); do not split per-class.
class MatchResultsArgs {
  const MatchResultsArgs({
    required this.loanTypeKey,
    required this.amount,
    required this.durationMonths,
    this.request,
    this.offers = const [],
  });

  /// Language-neutral loan category id: `car` | `mortgage` | `business` |
  /// `personal`. The screens resolve it to a localized label.
  final String loanTypeKey;

  /// Requested principal (EGP) — summary card.
  final double amount;

  /// Requested repayment duration in months — summary card.
  final int durationMonths;

  /// When set, the results screen submits it to `/api/v1/apply` (the wizard
  /// flow). Null for static summaries (saved offers / past applications).
  final ApplyRequest? request;

  /// Static offers shown when [request] is null.
  final List<MatchOffer> offers;

  /// Build the results payload from a wizard-mapped request. Summary fields are
  /// derived from the request so they always mirror the customer's answers.
  factory MatchResultsArgs.fromRequest({
    required ApplyRequest request,
    required String loanTypeKey,
  }) =>
      MatchResultsArgs(
        loanTypeKey: loanTypeKey,
        amount: double.tryParse(request.requestedAmountEGP) ?? 0,
        // 0 when the loan type never asked for a term: the header then shows no duration
        // rather than one nobody chose, and each offer carries its own effective term.
        durationMonths: request.preferredTenorMonths ?? 0,
        request: request,
      );

  /// Deterministic mock matches (used by widget tests + any static preview).
  factory MatchResultsArgs.mock({
    required String loanTypeKey,
    required double amount,
    required int durationMonths,
  }) {
    final term = durationMonths <= 0 ? 36 : durationMonths;
    return MatchResultsArgs(
      loanTypeKey: loanTypeKey,
      amount: amount,
      durationMonths: term,
      offers: [
        MatchOffer(
          termMonths: term,
          ratePct: 9.5,
          monthly: 4620,
          totalLabel: '166K',
          totalInterest: 16320,
          totalLoan: 166320,
          isTopPick: true,
        ),
        MatchOffer(
          termMonths: term,
          ratePct: 10.1,
          monthly: 4720,
          totalLabel: '170K',
          totalInterest: 20320,
          totalLoan: 170320,
        ),
        MatchOffer(
          termMonths: term,
          ratePct: 10.1,
          monthly: 4720,
          totalLabel: '170K',
          totalInterest: 20320,
          totalLoan: 170320,
        ),
      ],
    );
  }
}

/// A single bank match rendered by the list + details screens. The money fields
/// (rate, monthly, totals) feed the existing Figma widgets and are always
/// required. The identity/meta fields ([bankOfferId], [applicationId],
/// [bankName], …) are populated only for real offers (via
/// [MatchOffer.fromEntity]); saved-offer / past-application / mock offers leave
/// them at their defaults, and the details screen's proceed CTA stays inert
/// unless [applicationId] is set.
class MatchOffer {
  const MatchOffer({
    required this.termMonths,
    required this.ratePct,
    required this.monthly,
    required this.totalLabel,
    required this.totalInterest,
    required this.totalLoan,
    this.bankOfferId = '',
    this.applicationId = '',
    this.bankName = '',
    this.programCode = '',
    this.programFriendlyName = '',
    this.bankIsFeatured = false,
    this.requiredDocuments = const [],
    this.optionalDocuments = const [],
    this.feesBreakdown,
    this.loanAmount,
    this.cashReceived,
    this.maxLoan,
    this.collateralCeiling,
    this.bindingConstraint,
    this.requiredDownPayment,
    this.vehicleMaxTenorMonths,
    this.dbrPct,
    this.dbrCapPct,
    this.ltvCeilingPct,
    this.installmentPct,
    this.installmentCapPct,
    this.assetPrice,
    this.recognisedIncome,
    this.existingObligations,
    this.isTopPick = false,
    this.alreadyApplied = false,
    this.isSaved = false,
    this.rank = -1,
  });

  final int termMonths;

  /// Annual interest rate, e.g. `9.5` → "9.5%".
  final double ratePct;

  /// Monthly installment (EGP).
  final int monthly;

  /// Compact total shown on the list KPI cell, e.g. "166K".
  final String totalLabel;

  /// Total interest paid over the term (EGP) — details "Total interest" tile.
  final int totalInterest;

  /// Total repayable incl. principal + interest (EGP) — details "Total Loan".
  final int totalLoan;

  /// Persisted offer id — the select-offer key sent back to the backend.
  final String bankOfferId;

  /// Owning application id — needed for the select-offer call.
  final String applicationId;

  final String bankName;
  final String programCode;
  final String programFriendlyName;
  final bool bankIsFeatured;
  final List<String> requiredDocuments;

  /// v37.6.0 — documents the bank takes but does not insist on: listed with an
  /// "Optional" tag, never waited for.
  final List<String> optionalDocuments;

  /// Raw engine fee breakdown (shape TBD) — carried for the details screen.
  final Map<String, dynamic>? feesBreakdown;

  /// The principal the bank actually books (EGP) — the ask after the program
  /// ceiling and the debt-burden cap, plus the financed fees. Interest is
  /// charged on THIS, not on what the customer typed in the wizard.
  ///
  /// Null on mock / legacy offers, where [totalLoanPrincipal] is the fallback.
  final int? loanAmount;

  /// Cash that lands in the account (EGP) = [loanAmount] − financed fees.
  ///
  /// Shown because it is the only figure on the screen the customer can spend:
  /// every other amount is the bank's view of the deal. A 494 280 loan with
  /// ~9 700 of financed fees pays out 484 588, and nothing else said so.
  final int? cashReceived;

  /// Most this customer could borrow here (EGP): salary × DBR cap − existing
  /// obligations, present-valued over the term. Null on mock / legacy offers.
  final int? maxLoan;

  /// What this customer's own COLLATERAL supports here (EGP) — what the unit or the
  /// membership carries, before their existing payments are taken off.
  ///
  /// Worth its own line because it is the only figure on a no-payslip offer that explains
  /// where the number came from: nothing else on the card mentions the unit at all. Null on
  /// every program that reads an income instead.
  final int? collateralCeiling;

  /// Which reduction decided this amount, as a backend code — localized on the card.
  ///
  /// The engine has always known it and no surface said it, so a customer saw a cut amount
  /// with nothing explaining the cut. On an auto loan that is the difference between "borrow
  /// less" and "put more down".
  final String? bindingConstraint;

  /// Car offers: what the customer puts in — the price less the cash this offer pays out.
  final int? requiredDownPayment;

  /// The longest term this bank writes for THIS car, from its own model-year / origin /
  /// down-payment table. Carried beside the term actually offered: on its own a shortened
  /// term reads as an unexplained cut. Null wherever no vehicle table applied.
  final int? vehicleMaxTenorMonths;

  /// Debt-burden ratio this offer lands at, and the cap it was measured
  /// against — e.g. `48.9` against `60.0`.
  final double? dbrPct;
  final double? dbrCapPct;

  /// v37.10.0 — the most this bank finances, as a share of the price (the car's,
  /// or the unit's value on a mortgage). Null where the bank states none.
  final double? ltvCeilingPct;

  /// v37.10.0 — THIS loan's installment as a share of income, and the bank's
  /// limit on it (a mortgage's 40%). Shown only where the limit is stated.
  final double? installmentPct;
  final double? installmentCapPct;

  /// v37.10.1 — the unit's value (EGP) the bank finances a share of, on a
  /// mortgage; the car's price otherwise. Null where none was stated.
  final double? assetPrice;

  /// v37.10.1 — the monthly income (EGP) [dbrPct] and [installmentPct] were
  /// measured on, and the instalments the customer already pays. Together they
  /// say what income is left each month.
  final double? recognisedIncome;
  final double? existingObligations;

  /// The financed share of the unit (or car) this offer takes, in percent:
  /// the cash it pays out over the price — the figure the bank's limit
  /// ([ltvCeilingPct]) is measured against. Null without a price.
  double? get financedSharePct {
    final price = assetPrice;
    if (price == null || price <= 0) return null;
    return (cashReceived ?? offeredPrincipal) * 100 / price;
  }

  /// The instalments already paid as a share of the income, in percent. Null
  /// without both figures.
  double? get existingSharePct {
    final income = recognisedIncome;
    final existing = existingObligations;
    if (income == null || income <= 0 || existing == null) return null;
    return existing * 100 / income;
  }

  /// What the income leaves each month after the instalments already paid and
  /// this one (EGP). Null without both figures.
  double? get incomeLeft {
    final income = recognisedIncome;
    final existing = existingObligations;
    if (income == null || existing == null) return null;
    return income - existing - monthly;
  }

  /// True when the customer asked for less than they could have had. The only
  /// case where the ceiling tells them something the offer itself doesn't.
  bool get hasUnusedHeadroom => maxLoan != null && maxLoan! > offeredPrincipal;

  /// The booked principal, however this offer carries it: the explicit
  /// [loanAmount] for real offers, else derived from the totals.
  int get offeredPrincipal => loanAmount ?? totalLoanPrincipal;

  /// Financed principal (total repayable minus interest) — the fallback for
  /// mock / legacy offers that carry no [loanAmount]. [totalLoan] includes
  /// interest and would never be under the cap.
  int get totalLoanPrincipal => totalLoan - totalInterest;

  /// Top of the list — position 0 by the priority the customer actually stated.
  /// Drives the card's azure fill, azure border, near-white KPI cells and solid
  /// CTA: a "start here", never a claim about how likely this bank is to say yes.
  final bool isTopPick;

  /// True when this offer belongs to an application the customer already
  /// proceeded with (Applications screen). Hides the Apply CTA on the shared
  /// Offer Details screen — you can't re-apply to an already-applied offer.
  final bool alreadyApplied;

  /// True when the authenticated customer has already saved this offer — seeds
  /// the offer-details save/heart toggle on open (backend `isSaved` flag).
  final bool isSaved;

  /// 0-based place in the results list, which is what names the masked bank
  /// ("Partner bank A"). -1 where there is no list behind the offer (saved
  /// offers, past applications, mocks).
  final int rank;

  /// Build a display offer from a domain [OfferEntity]. Totals are derived on
  /// the entity (installment × term); [isTopPick] marks the top-ranked row.
  factory MatchOffer.fromEntity(
    OfferEntity e, {
    required String applicationId,
    required bool isTopPick,
    bool alreadyApplied = false,
    int rank = -1,
  }) {
    return MatchOffer(
      termMonths: e.effectiveTenorMonths,
      ratePct: e.effectiveRatePercent,
      monthly: e.monthlyInstallmentEGP.round(),
      totalLabel: _compact(e.totalRepayableEGP),
      totalInterest: e.totalInterestEGP.round(),
      totalLoan: e.totalRepayableEGP.round(),
      bankOfferId: e.bankOfferId,
      applicationId: applicationId,
      bankName: e.bankName,
      programCode: e.programCode,
      programFriendlyName: e.programFriendlyName,
      bankIsFeatured: e.bankIsFeatured,
      requiredDocuments: e.requiredDocuments,
      optionalDocuments: e.optionalDocuments,
      feesBreakdown: e.feesBreakdown,
      // `requestedLoanAmountEGP` is the backend's name for the CASH leg
      // (offered − financed fees), not for what the customer asked; the ask
      // lives on `MatchResultsArgs.amount`. Reading it as the request is how
      // the details screen ended up printing the wizard's 1 000 000 next to a
      // 46 500 installment that priced 494 280.
      loanAmount: e.effectiveLoanAmountEGP.round(),
      cashReceived: e.requestedLoanAmountEGP.round(),
      maxLoan: e.maxLoanAvailableEGP?.round(),
      collateralCeiling: e.collateralCeilingEGP?.round(),
      bindingConstraint: e.bindingConstraint,
      requiredDownPayment: e.requiredDownPaymentEGP?.round(),
      vehicleMaxTenorMonths: e.vehicleMaxTenorMonths,
      dbrPct: e.dbrPercent,
      dbrCapPct: e.dbrCapPercent,
      ltvCeilingPct: e.ltvCeilingPercent,
      installmentPct: e.installmentPercent,
      installmentCapPct: e.installmentCapPercent,
      assetPrice: e.assetPriceEGP,
      recognisedIncome: e.recognisedIncomeEGP,
      existingObligations: e.existingObligationsEGP,
      isTopPick: isTopPick,
      alreadyApplied: alreadyApplied,
      isSaved: e.isSaved,
      rank: rank,
    );
  }
}

/// Compact EGP total, e.g. 166320 → "166K", 1_200_000 → "1.2M".
String _compact(num v) {
  if (v >= 1e6) return '${_trim(v / 1e6)}M';
  if (v >= 1e3) return '${_trim(v / 1e3)}K';
  return v.round().toString();
}

/// Drop a trailing ".0": 1.0 → "1", 1.2 → "1.2".
String _trim(double v) {
  final r = (v * 10).round() / 10;
  return r == r.truncateToDouble() ? r.truncate().toString() : r.toString();
}

/// Resolve a language-neutral [loanTypeKey] to its localized noun
/// ("Mortgage", "Car", …). Shared by both offers screens.
String loanTypeLabel(AppLocalizations l, String loanTypeKey) {
  switch (loanTypeKey) {
    case 'car':
      return l.offer_type_car;
    case 'mortgage':
      return l.offer_type_mortgage;
    case 'business':
      return l.offer_type_business;
    case 'personal':
    default:
      return l.offer_type_personal;
  }
}
