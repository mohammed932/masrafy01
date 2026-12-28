import 'package:app/features/matching/domain/entities/apply_result_entity.dart';

/// Wire model for `POST /api/v1/apply`. Hand-written `fromJson` / `toEntity`
/// (the app does not use json_serializable for these). Handles BOTH envelopes:
///   - `{ success:true, data:{ applicationId, summary, matchedOffers[] } }`
///   - `{ success:false, code:'NO_MATCHING_PROGRAMS', meta:{ applicationId, ... } }`
/// The no-match envelope arrives as HTTP 200 (so Dio does not throw); it is a
/// valid result with `matched:false`, NOT a failure.
///
/// Money fields arrive as STRINGS (Principle I / A3) and are parsed here. Root
/// model + nested [OfferModel] / [SummaryModel] co-located in one file; do not
/// split per class.
class ApplyResultModel {
  const ApplyResultModel({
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
  final List<OfferModel> offers;

  /// Programs the engine checked but could not quote — most often because the
  /// applicant's existing payments use up the bank's whole allowed debt burden.
  /// Absent on applications matched before the field existed, hence the default.
  final List<UnavailableProgramModel> unavailablePrograms;
  final SummaryModel? summary;
  final String? noMatchPrimaryReason;

  /// `meta.details[].failedChecks`, flattened — one code per program.
  final List<String> noMatchFailedChecks;

  /// v37.14.0 — `meta.mostYouCanBorrowEGP` on a no-match: the most a mortgage
  /// bank hidden for its limits would lend these numbers. Absent unless one was
  /// hidden for them; `0` when the current installments already take it all.
  final double? mostYouCanBorrowEGP;

  /// v37.14.1 — `meta.mostYouCanBorrowLimitedBy == 'unit_value'`: the figure
  /// is the share of the unit's value a bank finances, not the income's.
  final bool mostLimitedByUnitValue;

  factory ApplyResultModel.fromJson(Map<String, dynamic> json) {
    final success = json['success'] == true;
    if (success) {
      final data = (json['data'] as Map<String, dynamic>?) ?? const {};
      final rawOffers = data['matchedOffers'];
      final offers = (rawOffers is List ? rawOffers : const [])
          .whereType<Map<String, dynamic>>()
          .map(OfferModel.fromJson)
          .toList();
      final rawSummary = data['summary'];
      final rawUnavailable = data['unavailablePrograms'];
      return ApplyResultModel(
        matched: true,
        applicationId: (data['applicationId'] as String?) ?? '',
        offers: offers,
        unavailablePrograms:
            (rawUnavailable is List ? rawUnavailable : const [])
                .whereType<Map<String, dynamic>>()
                .map(UnavailableProgramModel.fromJson)
                .toList(),
        summary: rawSummary is Map<String, dynamic>
            ? SummaryModel.fromJson(rawSummary)
            : null,
      );
    }
    final meta = (json['meta'] as Map<String, dynamic>?) ?? const {};
    final rawDetails = meta['details'];
    // Every program the engine checked, each WITH its reason. On a no-match that is all of
    // them, and it is what turns "no offers" into something the applicant can act on. An
    // older backend omits it, which reads as an empty list — the generic state, as before.
    final rawUnavailable = meta['unavailablePrograms'];
    return ApplyResultModel(
      matched: false,
      applicationId: (meta['applicationId'] as String?) ?? '',
      offers: const [],
      unavailablePrograms: (rawUnavailable is List ? rawUnavailable : const [])
          .whereType<Map<String, dynamic>>()
          .map(UnavailableProgramModel.fromJson)
          .toList(),
      noMatchPrimaryReason: meta['primaryReason'] as String?,
      // A decimal STRING on the wire (Principle I / A3), parsed for display.
      mostYouCanBorrowEGP: meta['mostYouCanBorrowEGP'] is String
          ? double.tryParse(meta['mostYouCanBorrowEGP'] as String)
          : null,
      mostLimitedByUnitValue: meta['mostYouCanBorrowLimitedBy'] == 'unit_value',
      noMatchFailedChecks: [
        for (final d in (rawDetails is List ? rawDetails : const [])
            .whereType<Map<String, dynamic>>())
          for (final c in (d['failedChecks'] is List
                  ? d['failedChecks'] as List
                  : const [])
              .whereType<String>())
            c,
      ],
    );
  }

  ApplyResultEntity toEntity() => ApplyResultEntity(
        matched: matched,
        applicationId: applicationId,
        offers: offers.map((o) => o.toEntity()).toList(),
        unavailablePrograms:
            unavailablePrograms.map((p) => p.toEntity()).toList(),
        summary: summary?.toEntity(),
        noMatchPrimaryReason: noMatchPrimaryReason,
        noMatchFailedChecks: noMatchFailedChecks,
        mostYouCanBorrowEGP: mostYouCanBorrowEGP,
        mostLimitedByUnitValue: mostLimitedByUnitValue,
      );
}

/// A program the engine checked but could not quote. Listed rather than hidden:
/// before this existed, an applicant whose obligations used up a bank's whole
/// allowed debt burden simply never saw that bank, with no reason given.
class UnavailableProgramModel {
  const UnavailableProgramModel({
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

  /// A backend reason code (`OBLIGATIONS_EXCEED_ALLOWANCE`, …). Localized on this
  /// side, never sent as English prose (Principle III).
  final String reason;
  final double? maxAffordableAmountEGP;
  final double? dbrCapPercent;

  /// When [reason] is `PRODUCT_RULE_GATE_FAILED`: WHICH condition refused, as one of
  /// the backend's closed gate-reason codes. Localized here like every other code.
  ///
  /// "A condition was not met" is not something a customer can act on; "the amount you
  /// have paid is below this bank's minimum" is.
  final String? gateReasonCode;

  /// When a collateral product read answers the customer has not given: which ones, by
  /// fact key. What lets the card say how many questions are still to answer instead of
  /// stating only that something is missing.
  final List<String> missingFactKeys;

  factory UnavailableProgramModel.fromJson(Map<String, dynamic> json) =>
      UnavailableProgramModel(
        programCode: (json['programCode'] as String?) ?? '',
        bankName: (json['bankName'] as String?) ?? '',
        programFriendlyName: (json['programFriendlyName'] as String?) ?? '',
        reason: (json['reason'] as String?) ?? '',
        // Money arrives as decimal STRINGS (Principle I / A3).
        maxAffordableAmountEGP:
            double.tryParse((json['maxAffordableAmountEGP'] as String?) ?? ''),
        dbrCapPercent:
            double.tryParse((json['dbrCapPercent'] as String?) ?? ''),
        gateReasonCode: json['gateReasonCode'] as String?,
        missingFactKeys:
            (json['missingFactKeys'] as List<dynamic>? ?? const <dynamic>[])
                .whereType<String>()
                .toList(),
      );

  UnavailableProgramEntity toEntity() => UnavailableProgramEntity(
        programCode: programCode,
        bankName: bankName,
        programFriendlyName: programFriendlyName,
        reason: reason,
        maxAffordableAmountEGP: maxAffordableAmountEGP,
        dbrCapPercent: dbrCapPercent,
        gateReasonCode: gateReasonCode,
        missingFactKeys: missingFactKeys,
      );
}

class OfferModel {
  const OfferModel({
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

  /// v37.6.0 — documents the bank takes but does not insist on. Absent on a
  /// server older than the field → none.
  final List<String> optionalDocuments;
  final List<String> matchReasons;
  final Map<String, dynamic>? feesBreakdown;

  /// Borrowing ceiling at this program: income × DBR cap − obligations,
  /// present-valued over the term. Independent of what was requested.
  final double? maxLoanAvailableEGP;

  /// What the customer's own COLLATERAL supports at this program, frozen at match time.
  ///
  /// Answers a different question from [maxLoanAvailableEGP]: this is what the unit or the
  /// membership carries, that one is what their existing payments leave room for. Null on
  /// every program that does not price off collateral.
  final double? collateralCeilingEGP;

  /// WHICH reduction decided this offer's amount — `ltv_ceiling`, `dbr_affordability`, …
  /// A backend code, localized on this side like every other (Principle III).
  final String? bindingConstraint;

  /// Car offers: the price less the cash paid out — what the customer puts in.
  final double? requiredDownPaymentEGP;

  /// The longest term this bank writes for THIS car — its model-year / origin /
  /// down-payment table's ceiling, before the customer's age or the programme's own floor
  /// touched the term. Read beside `effectiveTenorMonths`: on its own, a shortened term reads
  /// as an unexplained cut. Null on every offer no vehicle table applied to.
  final int? vehicleMaxTenorMonths;

  /// Where this offer's installment lands on the debt-burden scale, and the cap
  /// it was measured against. Null on offers written before the fields existed.
  final double? dbrPercent;
  final double? dbrCapPercent;

  /// v37.10.0 — the financed share, and this loan's installment against the
  /// income with the bank's limit on it. Null on older offers.
  final double? ltvCeilingPercent;
  final double? installmentPercent;
  final double? installmentCapPercent;

  /// v37.10.1 — the unit's value (or car's price), the income the two ratios
  /// were measured on, and the instalments already paid. Null on older offers.
  final double? assetPriceEGP;
  final double? recognisedIncomeEGP;
  final double? existingObligationsEGP;
  final bool isSaved;

  factory OfferModel.fromJson(Map<String, dynamic> json) {
    return OfferModel(
      bankOfferId: (json['bankOfferId'] as String?) ?? '',
      programCode: (json['programCode'] as String?) ?? '',
      programVersion: _toInt(json['programVersion']),
      bankName: (json['bankName'] as String?) ?? '',
      bankIsFeatured: json['bankIsFeatured'] == true,
      programFriendlyName: (json['programFriendlyName'] as String?) ?? '',
      effectiveRatePercent: _toDouble(json['effectiveRatePercent']),
      monthlyInstallmentEGP: _toDouble(json['monthlyInstallmentEGP']),
      requestedLoanAmountEGP: _toDouble(json['requestedLoanAmountEGP']),
      effectiveLoanAmountEGP: _toDouble(json['effectiveLoanAmountEGP']),
      requestedTenorMonths: _toInt(json['requestedTenorMonths']),
      effectiveTenorMonths: _toInt(json['effectiveTenorMonths']),
      requiredDocuments: _toStringList(json['requiredDocuments']),
      optionalDocuments: _toStringList(json['optionalDocuments']),
      matchReasons: _toStringList(json['matchReasons']),
      feesBreakdown: json['feesBreakdown'] is Map<String, dynamic>
          ? json['feesBreakdown'] as Map<String, dynamic>
          : null,
      maxLoanAvailableEGP: json['maxLoanAvailableEGP'] == null
          ? null
          : _toDouble(json['maxLoanAvailableEGP']),
      bindingConstraint: json['bindingConstraint'] as String?,
      vehicleMaxTenorMonths: json['vehicleMaxTenorMonths'] == null
          ? null
          : (json['vehicleMaxTenorMonths'] as num).toInt(),
      requiredDownPaymentEGP: json['requiredDownPaymentEGP'] == null
          ? null
          : _toDouble(json['requiredDownPaymentEGP']),
      collateralCeilingEGP: json['collateralCeilingEGP'] == null
          ? null
          : _toDouble(json['collateralCeilingEGP']),
      dbrPercent:
          json['dbrPercent'] == null ? null : _toDouble(json['dbrPercent']),
      dbrCapPercent: json['dbrCapPercent'] == null
          ? null
          : _toDouble(json['dbrCapPercent']),
      ltvCeilingPercent: json['ltvCeilingPercent'] == null
          ? null
          : _toDouble(json['ltvCeilingPercent']),
      installmentPercent: json['installmentPercent'] == null
          ? null
          : _toDouble(json['installmentPercent']),
      installmentCapPercent: json['installmentCapPercent'] == null
          ? null
          : _toDouble(json['installmentCapPercent']),
      assetPriceEGP: json['assetPriceEGP'] == null
          ? null
          : _toDouble(json['assetPriceEGP']),
      recognisedIncomeEGP: json['recognisedIncomeEGP'] == null
          ? null
          : _toDouble(json['recognisedIncomeEGP']),
      existingObligationsEGP: json['existingObligationsEGP'] == null
          ? null
          : _toDouble(json['existingObligationsEGP']),
      isSaved: json['isSaved'] == true,
    );
  }

  OfferEntity toEntity() => OfferEntity(
        bankOfferId: bankOfferId,
        programCode: programCode,
        programVersion: programVersion,
        bankName: bankName,
        bankIsFeatured: bankIsFeatured,
        programFriendlyName: programFriendlyName,
        effectiveRatePercent: effectiveRatePercent,
        monthlyInstallmentEGP: monthlyInstallmentEGP,
        requestedLoanAmountEGP: requestedLoanAmountEGP,
        effectiveLoanAmountEGP: effectiveLoanAmountEGP,
        requestedTenorMonths: requestedTenorMonths,
        effectiveTenorMonths: effectiveTenorMonths,
        requiredDocuments: requiredDocuments,
        optionalDocuments: optionalDocuments,
        matchReasons: matchReasons,
        feesBreakdown: feesBreakdown,
        maxLoanAvailableEGP: maxLoanAvailableEGP,
        collateralCeilingEGP: collateralCeilingEGP,
        bindingConstraint: bindingConstraint,
        requiredDownPaymentEGP: requiredDownPaymentEGP,
        vehicleMaxTenorMonths: vehicleMaxTenorMonths,
        dbrPercent: dbrPercent,
        dbrCapPercent: dbrCapPercent,
        ltvCeilingPercent: ltvCeilingPercent,
        installmentPercent: installmentPercent,
        installmentCapPercent: installmentCapPercent,
        assetPriceEGP: assetPriceEGP,
        recognisedIncomeEGP: recognisedIncomeEGP,
        existingObligationsEGP: existingObligationsEGP,
        isSaved: isSaved,
      );
}

class SummaryModel {
  const SummaryModel({
    required this.totalProgramsChecked,
    required this.eligiblePrograms,
    required this.bestInstallmentEGP,
    required this.bestRatePercent,
  });

  final int totalProgramsChecked;
  final int eligiblePrograms;
  final double bestInstallmentEGP;
  final double bestRatePercent;

  factory SummaryModel.fromJson(Map<String, dynamic> json) => SummaryModel(
        totalProgramsChecked: _toInt(json['totalProgramsChecked']),
        eligiblePrograms: _toInt(json['eligiblePrograms']),
        bestInstallmentEGP: _toDouble(json['bestInstallmentEGP']),
        bestRatePercent: _toDouble(json['bestRatePercent']),
      );

  ApplySummaryEntity toEntity() => ApplySummaryEntity(
        totalProgramsChecked: totalProgramsChecked,
        eligiblePrograms: eligiblePrograms,
        bestInstallmentEGP: bestInstallmentEGP,
        bestRatePercent: bestRatePercent,
      );
}

/// Accepts JSON numbers or numeric strings (money fields are strings).
double _toDouble(Object? v) {
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v) ?? 0;
  return 0;
}

int _toInt(Object? v) {
  if (v is num) return v.toInt();
  if (v is String) return int.tryParse(v) ?? 0;
  return 0;
}

List<String> _toStringList(Object? v) =>
    v is List ? v.whereType<String>().toList() : const [];
