import 'package:equatable/equatable.dart';


/// Domain result of `POST /api/v1/apply`. Two shapes collapse into one entity:
/// a MATCHED result carries [applicationId] + ranked [offers]; a NO-MATCH result
/// has `matched == false`, empty [offers], and an optional [noMatchPrimaryReason].
///
/// Root entity + nested [OfferEntity] / [ApplySummaryEntity] live in this one
/// file on purpose (payload co-location); do not split per class.
class ApplyResultEntity extends Equatable {
  const ApplyResultEntity({
    required this.matched,
    required this.applicationId,
    required this.offers,
    this.unavailablePrograms = const [],
    this.summary,
    this.noMatchPrimaryReason,
    this.noMatchFailedChecks = const [],
    this.mostYouCanBorrowEGP,
    this.mostLimitedByUnitValue = false,
  });

  final bool matched;
  final String applicationId;
  final List<OfferEntity> offers;

  /// Programs checked but not quotable — see [UnavailableProgramEntity].
  final List<UnavailableProgramEntity> unavailablePrograms;
  final ApplySummaryEntity? summary;
  final String? noMatchPrimaryReason;

  /// On a no-match, the check each program failed (`interest_rate`,
  /// `dbr_exceeded`, ...), one entry per program, in the order the backend
  /// listed them. Empty on a match. What the results screen reads to say WHY
  /// nothing matched rather than a bare "no offers".
  final List<String> noMatchFailedChecks;

  /// v37.14.0 — on a no-match, the most a mortgage bank hidden for its limits
  /// (80% of the unit / 40% this installment / 50% all installments) would
  /// lend these numbers. Null unless one was hidden for them; `0` when the
  /// current installments already take the whole allowance.
  final double? mostYouCanBorrowEGP;

  /// v37.14.1 — [mostYouCanBorrowEGP] is the share of the unit's value a bank
  /// finances (`meta.mostYouCanBorrowLimitedBy == 'unit_value'`), not what the
  /// income carries.
  final bool mostLimitedByUnitValue;

  @override
  List<Object?> get props => [
        matched,
        applicationId,
        offers,
        unavailablePrograms,
        summary,
        noMatchPrimaryReason,
        noMatchFailedChecks,
        mostYouCanBorrowEGP,
        mostLimitedByUnitValue,
      ];
}

/// A program the engine checked but could not quote, with the reason.
///
/// Listed, never hidden. An unaffordable bank that simply vanishes reads as "this
/// bank doesn't exist for me" when the truth is "your current payments use up its
/// limit" — which is actionable.
class UnavailableProgramEntity extends Equatable {
  const UnavailableProgramEntity({
    required this.programCode,
    required this.bankName,
    required this.programFriendlyName,
    required this.reason,
    this.maxAffordableAmountEGP,
    this.dbrCapPercent,
    this.gateReasonCode,
    this.missingFactKeys = const [],
  });

  final String programCode;
  final String bankName;
  final String programFriendlyName;

  /// Backend reason code, localized at the render site (Principle III).
  final String reason;

  /// The applicant's ceiling at this program, when he is priceable and simply has
  /// no room left.
  final double? maxAffordableAmountEGP;
  final double? dbrCapPercent;

  /// Which of a collateral product's CONDITIONS refused, when one did — a closed backend
  /// code, localized at the render site (Principle III).
  final String? gateReasonCode;

  /// Which answers a collateral product is still missing, by fact key.
  final List<String> missingFactKeys;

  @override
  List<Object?> get props => [
        programCode,
        bankName,
        programFriendlyName,
        reason,
        maxAffordableAmountEGP,
        dbrCapPercent,
        gateReasonCode,
        missingFactKeys,
      ];
}

/// One ranked bank offer. Money fields are parsed doubles (the wire sends
/// decimal strings — Principle I / A3); [feesBreakdown] stays raw JSON.
class OfferEntity extends Equatable {
  const OfferEntity({
    required this.bankOfferId,
    required this.programCode,
    required this.programVersion,
    required this.bankName,
    required this.bankIsFeatured,
    required this.programFriendlyName,
    required this.effectiveRatePercent,
    required this.monthlyInstallmentEGP,
    required this.requestedLoanAmountEGP,
    required this.effectiveLoanAmountEGP,
    required this.requestedTenorMonths,
    required this.effectiveTenorMonths,
    required this.requiredDocuments,
    this.optionalDocuments = const [],
    required this.matchReasons,
    this.feesBreakdown,
    this.maxLoanAvailableEGP,
    this.collateralCeilingEGP,
    this.bindingConstraint,
    this.requiredDownPaymentEGP,
    this.vehicleMaxTenorMonths,
    this.dbrPercent,
    this.dbrCapPercent,
    this.ltvCeilingPercent,
    this.installmentPercent,
    this.installmentCapPercent,
    this.assetPriceEGP,
    this.recognisedIncomeEGP,
    this.existingObligationsEGP,
    this.isSaved = false,
  });

  final String bankOfferId;
  final String programCode;
  final int programVersion;
  final String bankName;
  final bool bankIsFeatured;
  final String programFriendlyName;
  final double effectiveRatePercent;
  final double monthlyInstallmentEGP;
  final double requestedLoanAmountEGP;
  final double effectiveLoanAmountEGP;
  final int requestedTenorMonths;
  final int effectiveTenorMonths;
  final List<String> requiredDocuments;

  /// v37.6.0 — documents the bank takes but does not insist on.
  final List<String> optionalDocuments;
  final List<String> matchReasons;
  final Map<String, dynamic>? feesBreakdown;

  /// The most this applicant could borrow from this program — income × DBR cap
  /// minus existing obligations, present-valued over the term. Independent of
  /// the amount requested, so it answers "how much can I get" even when the
  /// customer asked for less.
  final double? maxLoanAvailableEGP;

  /// What the customer's COLLATERAL supports at this program — the ceiling the bank derived
  /// from the unit or the membership, before their existing payments are taken off.
  ///
  /// Distinct from [maxLoanAvailableEGP] on purpose: that one is what their obligations leave
  /// room for. Null unless the program prices off collateral, which is most of them.
  final double? collateralCeilingEGP;

  /// Which reduction decided the amount, frozen with the offer.
  final String? bindingConstraint;

  /// Car offers: what the customer has to put in.
  final double? requiredDownPaymentEGP;

  /// The longest term this bank writes for THIS car — its model-year / origin /
  /// down-payment table's ceiling, before the customer's age or the programme's own floor
  /// touched the term. Read beside `effectiveTenorMonths`: on its own, a shortened term reads
  /// as an unexplained cut. Null on every offer no vehicle table applied to.
  final int? vehicleMaxTenorMonths;

  /// Where this offer's installment lands on the debt-burden scale, and the cap
  /// it was measured against.
  final double? dbrPercent;
  final double? dbrCapPercent;

  /// v37.10.0 — the most this bank finances, as a share of the car's price or
  /// the unit's value. Null where the bank states no such share.
  final double? ltvCeilingPercent;

  /// v37.10.0 — THIS loan's installment as a share of income, and the bank's
  /// limit on it (a mortgage's 40%). The cap is null where none is stated.
  final double? installmentPercent;
  final double? installmentCapPercent;

  /// v37.10.1 — the price of what the bank finances (the unit's value on a
  /// mortgage), the monthly income [dbrPercent] and [installmentPercent] were
  /// measured on, and the instalments the applicant already pays. Null on
  /// offers written before the fields existed.
  final double? assetPriceEGP;
  final double? recognisedIncomeEGP;
  final double? existingObligationsEGP;

  /// True when the authenticated customer has already saved this offer.
  final bool isSaved;

  /// True when the customer asked for less than they could have borrowed —
  /// the case worth surfacing, since nothing else on the card reveals it.
  bool get hasUnusedHeadroom =>
      maxLoanAvailableEGP != null &&
      maxLoanAvailableEGP! > effectiveLoanAmountEGP;

  /// Total repayable over the effective term = installment × months.
  double get totalRepayableEGP => monthlyInstallmentEGP * effectiveTenorMonths;

  /// Interest paid = total repayable − financed principal (never negative).
  double get totalInterestEGP {
    final interest = totalRepayableEGP - effectiveLoanAmountEGP;
    return interest < 0 ? 0 : interest;
  }

  @override
  List<Object?> get props => [
        bankOfferId,
        programCode,
        programVersion,
        bankName,
        bankIsFeatured,
        programFriendlyName,
        effectiveRatePercent,
        monthlyInstallmentEGP,
        requestedLoanAmountEGP,
        effectiveLoanAmountEGP,
        requestedTenorMonths,
        effectiveTenorMonths,
        requiredDocuments,
        optionalDocuments,
        matchReasons,
        feesBreakdown,
        maxLoanAvailableEGP,
        collateralCeilingEGP,
        bindingConstraint,
        requiredDownPaymentEGP,
        vehicleMaxTenorMonths,
        dbrPercent,
        dbrCapPercent,
        ltvCeilingPercent,
        installmentPercent,
        installmentCapPercent,
        assetPriceEGP,
        recognisedIncomeEGP,
        existingObligationsEGP,
        isSaved,
      ];
}

/// Application-level roll-up returned alongside the offers.
class ApplySummaryEntity extends Equatable {
  const ApplySummaryEntity({
    required this.totalProgramsChecked,
    required this.eligiblePrograms,
    required this.bestInstallmentEGP,
    required this.bestRatePercent,
  });

  final int totalProgramsChecked;
  final int eligiblePrograms;
  final double bestInstallmentEGP;
  final double bestRatePercent;

  @override
  List<Object?> get props => [
        totalProgramsChecked,
        eligiblePrograms,
        bestInstallmentEGP,
        bestRatePercent
      ];
}
