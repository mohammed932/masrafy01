import 'package:app/features/matching/data/models/request/apply_request.dart';
import 'package:app/features/questionnaire/domain/entities/question_answer.dart';
import 'package:app/features/questionnaire/presentation/mappers/apply_mapping.dart';

/// The unit's value the applicant types (v37.10.0) — what a bank's financed
/// share ("up to 80% of the unit") is a share of. Mirrors
/// `MORTGAGE_UNIT_VALUE_QUESTION_CODE` in
/// `backend/src/questionnaire/mortgage-questions.ts`.
const String kMortgageUnitValueQuestion = 'mortgage_unit_value';

/// "What best describes your situation?" — I have a unit / I need a unit
/// (v37.10.0), recorded only. Mirrors `MORTGAGE_SITUATION_QUESTION_CODE`; its
/// two answer codes mirror `MORTGAGE_SITUATIONS`.
const String kMortgageSituationQuestion = 'mortgage_situation';
const String kMortgageSituationHave = 'have';
const String kMortgageSituationNeed = 'need';

/// Maps the questionnaire answers to a mortgage `ApplyRequest`.
///
/// Amount, tenor, income and current installments come from the bound NUMERIC
/// questions via [MoneyFigures] (feature 010 — no bucket midpoints). The unit's
/// value is a NUMERIC answer too (v37.10.0): it feeds `mortgageDetails`, and the
/// down payment is what the applicant does not borrow (value − amount). The
/// situation ("I have a unit" / "I need a unit") and the unit type ride along in
/// `questionnaireAnswers` only: they are recorded for the bank and change no
/// figure. The server reads the unit's value from the answers itself, so this
/// payload is a convenience, never the only copy.
///
/// Job, months in the current job and salary transfer go through the same
/// shared helpers as personal and car. No `age`: the server derives it from the
/// profile's birthday (A31).
///
/// Codes mirror `backend/prisma/seed-questionnaire.ts`.
ApplyRequest mapMortgageAnswersToApplyRequest(
  Map<String, QuestionAnswer> answers, {
  String? programNameKey,
  String? programType,
}) {
  final money = MoneyFigures.fromAnswers(answers);
  final employmentType =
      employmentTypeFor(pickedOption(answers, 'employment_status'));

  return ApplyRequest(
    loanPurpose: 'mortgage',
    requestedAmountEGP: money.requestedAmountEGP,
    preferredTenorMonths: money.tenorMonths,
    priority: mapPriority(pickedOption(answers, 'priority_factor')),
    employment: EmploymentPayload(
      employmentType: employmentType,
      monthlyNetSalaryEGP: money.monthlyIncomeEGP,
      // Read from the answer, never assumed: this once passed `null`, so all three
      // mortgage programmes' `minMonthsInJob: 6` was checked against the 24-month
      // fallback rather than what the applicant said.
      monthsInJob: monthsInJobFrom(answers),
      salaryTransferType: salaryTransferTypeFrom(answers),
      companyName: 'N/A',
      companyType: companyTypeFor(employmentType),
    ),
    obligations: ObligationsPayload(
      existingMonthlyObligationsEGP: money.existingObligationsEGP,
      hasCurrentLoan: money.hasCurrentLoan,
      hasPreviousRejection: pickedOption(answers, 'prior_rejection') == 'yes',
    ),
    assets: const AssetsPayload(),
    mortgageDetails: _mortgageDetails(answers, money.requestedAmountEGP),
    category: 'mortgage',
    programNameKey: programNameKey,
    programType: programType,
    questionnaireAnswers: toSubmittedAnswers(answers),
  );
}

/// The unit as the applicant described it, or null when the program did not
/// ask its value (an older questionnaire) — never a made-up figure.
MortgageDetailsPayload? _mortgageDetails(
  Map<String, QuestionAnswer> answers,
  String requestedAmountEGP,
) {
  final value = num.tryParse(
    numericOf(answers, kMortgageUnitValueQuestion) ?? '',
  );
  if (value == null || !value.isFinite || value <= 0) return null;
  final asked = num.tryParse(requestedAmountEGP) ?? 0;
  return MortgageDetailsPayload(
    propertyValueEGP: egp(value),
    downPaymentEGP: egp(value - asked),
    // The registry accepts only `apartment | twin_house | villa`; the unit
    // type the applicant picks (residential / commercial / North Coast) is
    // recorded through `questionnaireAnswers`, and nothing prices it.
    propertyType: 'apartment',
    isCompound: false,
    constructionStage: 'ready',
  );
}
