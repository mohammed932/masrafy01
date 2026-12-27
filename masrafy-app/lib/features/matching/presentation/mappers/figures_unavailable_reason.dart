/// Backend "no figures" reason code → the sentence the customer reads.
///
/// Principle III: the API returns a stable CODE and never English, so the whole
/// vocabulary is localized here. Every code has an entry — including the two feature
/// 011 added — and anything unrecognised falls back to the generic line rather than
/// rendering a raw token like `SURROGATE_FACT_MISSING` on a customer's screen.
///
/// **The program stays LISTED and stays RANKED** (FR-022, FR-024). A reason replaces
/// the FIGURES, never the card: a bank that silently disappears reads as "this bank
/// doesn't exist for me" when the truth is something the applicant can act on. And a
/// program with no figures is never shown as `0` — the two feature 011 reasons exist
/// precisely so "we haven't asked you this yet" and "your answer isn't in this bank's
/// table" can be said out loud instead of being mistaken for an income of nothing
/// (FR-020, FR-023).
///
/// Mirrors `FIGURES_UNAVAILABLE_REASONS` in `backend/src/matching/types.ts`.
library;

import 'package:app/l10n/generated/app_localizations.dart';

/// The reason codes this app knows how to explain.
class FiguresUnavailableReasons {
  const FiguresUnavailableReasons._();

  static const String noRecognisedIncome = 'NO_RECOGNISED_INCOME';
  static const String obligationsExceedAllowance =
      'OBLIGATIONS_EXCEED_ALLOWANCE';
  static const String belowProgramMinAmount = 'BELOW_PROGRAM_MIN_AMOUNT';

  /// The applicant ASKED for less than this bank writes, with the debt burden never in
  /// question. Its own code because the advice is the opposite of
  /// [belowProgramMinAmount]'s: ask for MORE, rather than owe less.
  static const String requestedBelowProgramMinAmount =
      'REQUESTED_BELOW_PROGRAM_MIN_AMOUNT';
  static const String ageAtMaturity = 'AGE_AT_MATURITY';
  static const String programMisconfigured = 'PROGRAM_MISCONFIGURED';

  /// Feature 011 — the rule's fact was never asked, or was skipped.
  static const String surrogateFactMissing = 'SURROGATE_FACT_MISSING';

  /// Feature 011 — the fact was answered, but no row or band covers it.
  static const String surrogateNoMatchingRow = 'SURROGATE_NO_MATCHING_ROW';

  /// A COLLATERAL product's own condition refused — the share paid is short, the
  /// ownership contract is outside the bank's window, the strongest unit was not
  /// confirmed. Which condition is in `gateReasonCode`, and that is the sentence worth
  /// showing: "a condition was not met" is not something a customer can act on.
  static const String productRuleGateFailed = 'PRODUCT_RULE_GATE_FAILED';

  /// The bank's own cap table has no row for the answers given, and the bank chose refusal
  /// over falling back to its programme maximum. Emitted by the backend since the fact-keyed
  /// cap shipped, and it had no sentence here — it fell through to the generic line.
  static const String noMaxLoanForAnswer = 'NO_MAX_LOAN_FOR_ANSWER';

  /// The no-payslip product this programme quotes from has been switched off by an operator.
  /// Also emitted since v22 and also missing a sentence until now.
  static const String surrogateProductRetired = 'SURROGATE_PRODUCT_RETIRED';

  /// The bank prices off a GRID — down payment against term against insurance — and states
  /// no cell for this combination, having chosen refusal over a fallback rate. There is no
  /// safe fallback for a price, so the honest answer is that this bank does not quote it.
  static const String noRateForAnswer = 'NO_RATE_FOR_ANSWER';

  /// The bank finances no car of this model year, country of origin, or at this down
  /// payment. Separate from every income reason: nothing about the applicant was refused.
  static const String vehicleNotEligible = 'VEHICLE_NOT_ELIGIBLE';

  /// v37.13.0 — a mortgage bank's numbers broke one of the client calculator's
  /// limits: finance over 80% of the unit's value, this installment over 40% of
  /// the income, or all installments over 50%. The request is never shrunk to
  /// fit; the bank is hidden instead, and the customer told the most they can
  /// borrow (`mostYouCanBorrowEGP`). Its sentence is here for any surface that
  /// does list it (Principle III).
  static const String mortgageLimitsNotMet = 'MORTGAGE_LIMITS_NOT_MET';

  /// Every code, so a test can assert none is left without a sentence.
  static const List<String> all = [
    noRecognisedIncome,
    obligationsExceedAllowance,
    belowProgramMinAmount,
    requestedBelowProgramMinAmount,
    ageAtMaturity,
    programMisconfigured,
    surrogateFactMissing,
    surrogateNoMatchingRow,
    productRuleGateFailed,
    noMaxLoanForAnswer,
    surrogateProductRetired,
    noRateForAnswer,
    vehicleNotEligible,
    mortgageLimitsNotMet,
  ];
}

/// The conditions a collateral product can refuse on — the backend's closed
/// `GATE_REASON_CODES`.
///
/// A closed list, and it has to be: a gate's own ID is authored by an operator on the
/// program catalog and could never have a translation, so the engine reports one of these
/// instead and every one has a sentence in both locales (Principle III / A2).
class GateReasonCodes {
  const GateReasonCodes._();

  static const String downPaymentBelowMin = 'DOWN_PAYMENT_BELOW_MIN';
  static const String unitPriceBelowMin = 'UNIT_PRICE_BELOW_MIN';
  static const String contractTooNew = 'CONTRACT_TOO_NEW';
  static const String contractTooOld = 'CONTRACT_TOO_OLD';
  static const String ownershipNotConfirmed = 'OWNERSHIP_NOT_CONFIRMED';
  static const String multiUnitNotConfirmed = 'MULTI_UNIT_NOT_CONFIRMED';
  static const String selfEmployedDocsMissing = 'SELF_EMPLOYED_DOCS_MISSING';
  static const String businessTooNew = 'BUSINESS_TOO_NEW';
  static const String loanTooNew = 'LOAN_TOO_NEW';
  static const String notMet = 'GATE_NOT_MET';

  static const List<String> all = [
    downPaymentBelowMin,
    unitPriceBelowMin,
    contractTooNew,
    contractTooOld,
    ownershipNotConfirmed,
    multiUnitNotConfirmed,
    selfEmployedDocsMissing,
    businessTooNew,
    loanTooNew,
    notMet,
  ];
}

/// The localized sentence for a backend reason code.
///
/// `gateReasonCode` is consulted FIRST when the reason is a refused collateral condition:
/// the generic line ("a condition your answers don't meet") is true and useless, and the
/// specific one names something the customer can go and change.
String figuresUnavailableLabel(
  AppLocalizations l10n,
  String? reasonCode, {
  String? gateReasonCode,
}) {
  if (reasonCode == FiguresUnavailableReasons.productRuleGateFailed) {
    return gateReasonLabel(l10n, gateReasonCode);
  }
  switch (reasonCode) {
    case FiguresUnavailableReasons.noRecognisedIncome:
      return l10n.reason_no_recognised_income;
    case FiguresUnavailableReasons.obligationsExceedAllowance:
      return l10n.reason_obligations_exceed_allowance;
    case FiguresUnavailableReasons.belowProgramMinAmount:
      return l10n.reason_below_program_min_amount;
    case FiguresUnavailableReasons.requestedBelowProgramMinAmount:
      return l10n.reason_requested_below_program_min_amount;
    case FiguresUnavailableReasons.ageAtMaturity:
      return l10n.reason_age_at_maturity;
    case FiguresUnavailableReasons.programMisconfigured:
      return l10n.reason_program_misconfigured;
    case FiguresUnavailableReasons.surrogateFactMissing:
      return l10n.reason_surrogate_fact_missing;
    case FiguresUnavailableReasons.surrogateNoMatchingRow:
      return l10n.reason_surrogate_no_matching_row;
    case FiguresUnavailableReasons.noMaxLoanForAnswer:
      return l10n.results_unavailable_no_max_for_answer;
    case FiguresUnavailableReasons.surrogateProductRetired:
      return l10n.results_unavailable_product_retired;
    case FiguresUnavailableReasons.noRateForAnswer:
      return l10n.results_unavailable_no_rate_for_answer;
    case FiguresUnavailableReasons.vehicleNotEligible:
      return l10n.results_unavailable_vehicle_not_eligible;
    case FiguresUnavailableReasons.mortgageLimitsNotMet:
      return l10n.results_unavailable_mortgage_limits_not_met;
    case FiguresUnavailableReasons.productRuleGateFailed:
      // Reachable only when no gate code came with it — a build that predates one of the
      // conditions, or an older application replayed.
      return l10n.gate_not_met;
    default:
      // A code this build predates. The generic line is honest and says nothing
      // false; printing the token would leak an internal identifier onto the screen.
      return l10n.results_unavailable_generic;
  }
}

/// The localized sentence for one refused condition.
///
/// An unrecognised code falls back to the generic line rather than printing the token: a
/// build that predates a condition must not put `MULTI_UNIT_NOT_CONFIRMED` on a customer's
/// screen.
String gateReasonLabel(AppLocalizations l10n, String? gateReasonCode) {
  switch (gateReasonCode) {
    case GateReasonCodes.downPaymentBelowMin:
      return l10n.gate_down_payment_below_min;
    case GateReasonCodes.unitPriceBelowMin:
      return l10n.gate_unit_price_below_min;
    case GateReasonCodes.contractTooNew:
      return l10n.gate_contract_too_new;
    case GateReasonCodes.contractTooOld:
      return l10n.gate_contract_too_old;
    case GateReasonCodes.ownershipNotConfirmed:
      return l10n.gate_ownership_not_confirmed;
    case GateReasonCodes.multiUnitNotConfirmed:
      return l10n.gate_multi_unit_not_confirmed;
    case GateReasonCodes.selfEmployedDocsMissing:
      return l10n.gate_self_employed_docs_missing;
    case GateReasonCodes.businessTooNew:
      return l10n.gate_business_too_new;
    case GateReasonCodes.loanTooNew:
      return l10n.gate_loan_too_new;
    default:
      return l10n.gate_not_met;
  }
}
