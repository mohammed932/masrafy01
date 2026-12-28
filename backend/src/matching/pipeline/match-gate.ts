/**
 * WHICH PROGRAMS THE CUSTOMER IS SHOWN (operator decision, 2026-11-07; constitution v36.0.0).
 *
 * The customer is shown only what they match. Two halves, both decided here so the preview,
 * the admin simulator and apply decide them the same way (A33):
 *
 *   1. THE RULES A BANK STATES ON THE PROGRAM, as far as the questionnaire asks about them —
 *      age, minimum income, months in the job, and (payslip programs) whether the salary can
 *      be transferred. A rule whose answer the customer has not given is NOT held against
 *      them: "not answered yet" is not "does not match".
 *
 *      Deliberately NOT enforced, though stored on every program:
 *        - the job type — nobody is asked it any more (v30.18.0): the program the customer
 *          picked answers it, so enforcing it hid every self-employed / retired program;
 *        - the loan amount and the term — the quote already cuts both to the program's limits;
 *        - the "requires a deposit / compound / club / car loan / card / existing loan" flags —
 *          those answers reach the engine through the product's own facts, and the product's
 *          calculation and conditions already refuse a customer who lacks them.
 *
 *   2. AN OFFER. A program the engine could not price for a reason that is a VERDICT about this
 *      customer (the bank does not finance that car, a condition failed, the amount is below
 *      the program's floor, the debts leave no room…) is not shown. One it could not price only
 *      because an answer is still to come stays listed until it arrives.
 */

import { Decimal } from '@prisma/client/runtime/library';
import type { ApplicantProfile, BankProgramSnapshot, FiguresUnavailableReason } from '../types';
import { checkEligibility } from './eligibility-checker';
import { groupsFor } from './product-groups';
import { applyCompanyTypeAdjustment, resolveAssumedIncome } from './income-resolver';
import { shouldConsultIncomeRule } from './quote';
import type { IncomeResolution } from '../types';
import type { MortgageMostLimit } from './mortgage-calculator';

/** The eligibility codes that hide a program (see the header for what is left out, and why). */
export const ENFORCED_ELIGIBILITY_CHECKS = [
  'age',
  'monthly_income',
  'months_in_job',
  'salary_transfer',
  'car_condition',
] as const;
export type EnforcedEligibilityCheck = (typeof ENFORCED_ELIGIBILITY_CHECKS)[number];

/** Could-not-price reasons that mean "an answer is still to come", not "does not match". */
export const PENDING_REASONS: ReadonlySet<string> = new Set<
  FiguresUnavailableReason | 'MONEY_FIGURE_MISSING'
>(['MONEY_FIGURE_MISSING', 'SURROGATE_FACT_MISSING']);

/** True when a could-not-price reason hides the program (anything but "an answer is still to come"). */
export function hidesProgram(reason: string): boolean {
  return !PENDING_REASONS.has(reason);
}

/** The fact the "Is the car new or used?" answer arrives as (v37.1.0). */
export const CAR_CONDITION_FACT_KEY = 'car_condition';

/** A transfer the bank counts — any of these on the program's list is met by a "yes". */
const TRANSFER_KINDS = ['payroll', 'salary_transfer_letter', 'income_transfer_letter'];

/**
 * The income the bank's minimum is measured against — exactly what the quote will price on:
 * the product's figure for a no-payslip program, the declared salary otherwise (after the
 * bank's own recognition percentage for the employer's sector). Resolved ONCE and handed to
 * `quoteProgram` too, so the gate and the quote can never read two different incomes.
 */
export function resolveGateIncome(args: {
  profile: ApplicantProfile;
  program: BankProgramSnapshot;
  parentKeyByValue?: Readonly<Record<string, string>>;
}): { incomeResolution: IncomeResolution | null; assumedIncome: Decimal } {
  const { profile, program } = args;
  const parentKeyByValue = groupsFor(program, args.parentKeyByValue);
  const incomeResolution = shouldConsultIncomeRule(profile, program)
    ? resolveAssumedIncome({
        profile,
        income: program.incomeAssumption,
        eligibility: program.eligibility,
        programBankName: program.bankName,
        ...(parentKeyByValue !== undefined ? { parentKeyByValue } : {}),
      })
    : null;
  const rawIncome =
    incomeResolution?.incomeEGP ?? profile.employment?.monthlyNetSalaryEGP ?? new Decimal(0);
  const declaredOrigin =
    incomeResolution === null ||
    incomeResolution.origin === 'declared' ||
    incomeResolution.origin === 'declared_over_surrogate';
  const assumedIncome = declaredOrigin
    ? applyCompanyTypeAdjustment(rawIncome, profile, program.eligibility)
    : rawIncome;
  return { incomeResolution, assumedIncome };
}

/** The enforced rules this customer fails on this program — empty means it may be shown. */
export function failedMatchRules(
  profile: ApplicantProfile,
  program: BankProgramSnapshot,
  assumedIncome: Decimal,
): EnforcedEligibilityCheck[] {
  const failed: EnforcedEligibilityCheck[] = [];
  const all = checkEligibility(profile, program, assumedIncome).failedChecks;
  if (all.includes('age')) failed.push('age');
  // A no-payslip income that is not yet worked out (its facts still to come) is not "too low".
  if (all.includes('monthly_income') && assumedIncome.greaterThan(0)) failed.push('monthly_income');
  if (profile.answered?.monthsInJob === true && all.includes('months_in_job'))
    failed.push('months_in_job');
  if (profile.answered?.salaryTransfer === true && program.programType !== 'income_surrogate') {
    const accepted = program.eligibility.acceptedSalaryTransferTypes ?? [];
    const canTransfer = profile.employment.salaryTransferType !== 'none';
    const met =
      accepted.length === 0 ||
      (canTransfer ? accepted.some((t) => TRANSFER_KINDS.includes(t)) : accepted.includes('none'));
    if (!met) failed.push('salary_transfer');
  }
  // v37.1.0 — a car program that finances only new (or only used) cars, and a customer who
  // said the other. Unanswered hides nothing, as for the rules above.
  const kind = profile.surrogateFacts?.[CAR_CONDITION_FACT_KEY];
  if (
    kind?.kind === 'choice' &&
    (program.carCondition === 'new' || program.carCondition === 'used') &&
    kind.optionCode !== program.carCondition
  ) {
    failed.push('car_condition');
  }
  return failed;
}

/** The amount question's number rules — what its field accepts. */
export interface AnswerGrid {
  minValue: Decimal | null;
  maxValue: Decimal | null;
  step: Decimal | null;
}

/**
 * WHAT A CUSTOMER NO BANK FITS IS TOLD (v37.14.0, operator's call 2026-12-27): the client's
 * mortgage calculator shows "the most you can borrow" beside a result that does not pass, and
 * a program that does not pass is hidden here. So when nothing is shown, the customer is told
 * the most any hidden mortgage program would lend them — the spec's `most`, carried on
 * `MORTGAGE_LIMITS_NOT_MET` as `maxAffordableAmountEGP` — and can ask for that instead.
 *
 * v37.14.1 — told as an amount they CAN ask: rounded down onto the amount question's `grid`
 * (its step counted up from its minimum, as `validateNumeric` and the app's field count it).
 * The spec's 1,376,513.82 under a 1,000 step was told as "1,376,513", which the field then
 * refused ("values go up in 1,000s"); it is now told as 1,376,000. Rounded DOWN, so the figure
 * still passes every limit. Below the minimum there is no grid point under it: told as is.
 *
 * `null` when no program was hidden for its mortgage limits. Zero is an answer: the current
 * installments already take the whole allowance.
 */
export function mostYouCanBorrow(
  refusals: readonly {
    reason: string;
    maxAffordableAmountEGP?: Decimal | undefined;
    mostLimitedBy?: MortgageMostLimit | undefined;
  }[],
  grid?: AnswerGrid | null,
): { amountEGP: Decimal; limitedBy: MortgageMostLimit } | null {
  let most: { amountEGP: Decimal; limitedBy: MortgageMostLimit } | null = null;
  for (const refusal of refusals) {
    if (refusal.reason !== 'MORTGAGE_LIMITS_NOT_MET') continue;
    const amount = refusal.maxAffordableAmountEGP;
    if (amount === undefined || !amount.isFinite()) continue;
    if (most === null || amount.greaterThan(most.amountEGP)) {
      // v37.14.1 — and WHY it is that figure, from the same program, so the customer is told
      // "banks finance only part of the unit's value" rather than blaming their income.
      most = { amountEGP: amount, limitedBy: refusal.mostLimitedBy ?? 'income' };
    }
  }
  return most === null ? null : { ...most, amountEGP: ontoAnswerGrid(most.amountEGP, grid) };
}

/** [amount] rounded down onto [grid]; unchanged without a usable step or below the minimum. */
function ontoAnswerGrid(amount: Decimal, grid: AnswerGrid | null | undefined): Decimal {
  const step = grid?.step ?? null;
  if (step === null || !step.greaterThan(0)) return amount;
  const base = grid?.minValue ?? new Decimal(0);
  const capped = grid?.maxValue != null ? Decimal.min(amount, grid.maxValue) : amount;
  if (capped.lessThan(base)) return capped;
  return base.plus(capped.minus(base).div(step).floor().mul(step));
}
