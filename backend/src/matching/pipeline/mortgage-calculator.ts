/**
 * The client's mortgage calculator (`masrafy-mortgage-spec.md` §4), run once per bank program.
 *
 * The owner's spec is a single pure function, `mortgage(input, config)`, over five figures the
 * admin sets — rate, this installment's limit, all installments' limit, the financed share and
 * the longest term — and "if banks need different values, store one config per bank and run
 * the same function once for each". This is that function: the bank program IS the config
 * (rate → `pricing`, limits → `eligibility.installmentCapPercent` / the debt-burden cap,
 * financed share → `loanLimits.ltvCeilingPercent`, term → `tenor`), and `quoteProgram` calls it
 * for every mortgage program (v37.14.0).
 *
 *   r        = rate / 100 / 12          n = months
 *   cap      = value × ltv / 100        fin = min(amount, cap)
 *   inst     = fin ÷ factor             factor = (1 − (1 + r)^−n) / r   (r = 0 → n)
 *   ltvRatio = amount / value
 *   share    = inst / income            (this installment)
 *   after    = (exist + inst) / income  (all installments)
 *   most     = min(cap, max(0, min(income × installmentCap, income × dbrCap − exist)) × factor)
 *   pass     = ltvRatio ≤ ltv  AND  share ≤ installmentCap  AND  after ≤ dbrCap
 *
 * Unrounded end to end — the spec rounds "for display only, never between steps" — and each
 * comparison allows the spec's 1e-9. The annuity is `pmt.ts`'s, so the instalment checked here
 * is the one the offer shows, before its piastre rounding.
 *
 * Pure: no Nest, no Prisma, no clock (Principle V). Decimal only (Principle I).
 */

import { Decimal } from '@prisma/client/runtime/library';

import { maxPrincipalRaw, monthlyInstallmentRaw } from './pmt';
import type { RateBasis } from './rate-basis';

/** The spec's tolerance on its three comparisons. */
const TOLERANCE = new Decimal('1e-9');

/** One of the spec's three limits, named for the admin's "why hidden" line. */
export type MortgageLimit = 'financed_share' | 'installment_cap' | 'debt_burden';

/**
 * What sets `most` (v37.14.1): the unit-value ceiling (`value × ltv`) when it is the lower of
 * the two, else the income allowance — so the customer is told the right reason.
 */
export type MortgageMostLimit = 'unit_value' | 'income';

export interface MortgageCalculationInput {
  /** The unit's value. `undefined` when it was not answered: the share is then not checked. */
  unitValueEGP: Decimal | undefined;
  /** The amount asked for (after the bank's own maximum, which the spec does not state). */
  amountEGP: Decimal;
  /** Net monthly income, as the applicant gave it. */
  incomeEGP: Decimal;
  /** Current monthly installments. */
  existingEGP: Decimal;
  annualRatePercent: Decimal;
  tenorMonths: number;
  rateBasis?: RateBasis;
}

export interface MortgageCalculationLimits {
  /** Finance limit, % of the unit's value. `null` = the program states none. */
  ltvPercent: Decimal | null;
  /** This installment's limit, % of income. `undefined` = the program states none. */
  installmentCapPercent: Decimal | undefined;
  /** All installments' limit, % of income. */
  dbrCapPercent: Decimal;
}

export interface MortgageCalculation {
  /** value × ltv — `null` when either is missing. */
  capEGP: Decimal | null;
  /** min(amount, cap). */
  financedEGP: Decimal;
  installmentEGP: Decimal;
  totalEGP: Decimal;
  interestEGP: Decimal;
  /** amount ÷ value — `null` without a value. */
  ltvRatio: Decimal | null;
  /** installment ÷ income — `null` without an income. */
  share: Decimal | null;
  /** (existing + installment) ÷ income — `null` without an income. */
  after: Decimal | null;
  leftEGP: Decimal;
  /** The most this income carries at this rate and term, under the cap. */
  mostEGP: Decimal;
  /** Which of the two ceilings `mostEGP` is. */
  mostLimitedBy: MortgageMostLimit;
  /** The limits the numbers break, in the spec's order. Empty = pass. */
  failed: MortgageLimit[];
}

export function mortgageCalculation(
  input: MortgageCalculationInput,
  limits: MortgageCalculationLimits,
): MortgageCalculation {
  const zero = new Decimal(0);
  const value =
    input.unitValueEGP !== undefined && input.unitValueEGP.isFinite() && input.unitValueEGP.gt(0)
      ? input.unitValueEGP
      : null;
  const capEGP =
    value !== null && limits.ltvPercent !== null ? value.mul(limits.ltvPercent).div(100) : null;
  const financedEGP = capEGP !== null ? Decimal.min(input.amountEGP, capEGP) : input.amountEGP;

  const installmentEGP = monthlyInstallmentRaw(
    financedEGP,
    input.annualRatePercent,
    input.tenorMonths,
    input.rateBasis,
  );
  const totalEGP = installmentEGP.mul(input.tenorMonths);
  const interestEGP = totalEGP.minus(financedEGP);

  const income = input.incomeEGP;
  const hasIncome = income.isFinite() && income.gt(0);
  const ltvRatio = value !== null ? input.amountEGP.div(value) : null;
  const share = hasIncome ? installmentEGP.div(income) : null;
  const after = hasIncome ? input.existingEGP.plus(installmentEGP).div(income) : null;
  const leftEGP = income.minus(input.existingEGP).minus(installmentEGP);

  // The room the two income limits leave, then the principal that room carries.
  const byDbr = income.mul(limits.dbrCapPercent).div(100).minus(input.existingEGP);
  const room = Decimal.max(
    zero,
    limits.installmentCapPercent !== undefined
      ? Decimal.min(income.mul(limits.installmentCapPercent).div(100), byDbr)
      : byDbr,
  );
  const carried = hasIncome
    ? maxPrincipalRaw(room, input.annualRatePercent, input.tenorMonths, input.rateBasis)
    : zero;
  const mostEGP = capEGP !== null ? Decimal.min(capEGP, carried) : carried;
  const mostLimitedBy: MortgageMostLimit =
    capEGP !== null && capEGP.lessThan(carried) ? 'unit_value' : 'income';

  const within = (ratio: Decimal | null, percent: Decimal | undefined | null): boolean =>
    ratio === null || percent === null || percent === undefined
      ? true
      : ratio.lessThanOrEqualTo(percent.div(100).plus(TOLERANCE));

  const failed: MortgageLimit[] = [];
  if (!within(ltvRatio, limits.ltvPercent)) failed.push('financed_share');
  // Without an income neither ratio exists: the quote refuses that applicant on its own
  // (`NO_RECOGNISED_INCOME`) before it gets here.
  if (!within(share, limits.installmentCapPercent)) failed.push('installment_cap');
  if (!within(after, limits.dbrCapPercent)) failed.push('debt_burden');

  return {
    capEGP,
    financedEGP,
    installmentEGP,
    totalEGP,
    interestEGP,
    ltvRatio,
    share,
    after,
    leftEGP,
    mostEGP,
    mostLimitedBy,
    failed,
  };
}
