/**
 * The share of a car's price — or a unit's value — a program will finance.
 *
 * Pure module: no Nest, no Prisma, no clock (Constitution Principle V).
 *
 * ─── Why this exists ──────────────────────────────────────────────────────────
 *
 * Every auto sheet states the same pair twice over: a down payment the customer puts in and
 * the share the bank then finances (60% down → 40% financed). Until now the platform stored
 * `loanLimits.ltvCeilingPercent` and READ IT NOWHERE — a program could state 40% and the
 * engine would happily quote the whole price against it.
 *
 * The cap belongs here and not in the income rule, for the reason spec §10.2 gives about
 * every other "take the lower" line on a sheet: it is a ceiling on the AMOUNT, not a second
 * way of guessing the income, and the two are in different units until the rate and the tenor
 * exist. `quote.ts` folds it in beside the program's flat maximum, its fact-keyed cap table
 * and the collateral ceiling, and the lowest of them wins.
 *
 * ─── A car, or a unit (v37.10.0) ──────────────────────────────────────────────
 *
 * A mortgage states the same share against a different asset: the bank lends at most 80% of
 * the unit's value. Until v37.10.0 the engine read the car's price only, because a mortgage's
 * value was a bucket midpoint; the unit's value is now a number the applicant types
 * (`mortgage_unit_value`), so `financedAssetPriceFor` hands the quote the price of whatever the
 * PROGRAM finances — the unit on a mortgage program, the car on every other — and the rest of
 * this module is the same arithmetic on either.
 *
 * ─── Absent means absent ──────────────────────────────────────────────────────
 *
 * `null` — never zero — whenever the program states no percentage, states one outside
 * (0, 100], or the applicant told us nothing about the asset. A zero cap would be a blank card
 * with no stated reason, and a car-shaped cap must not reach a personal loan.
 */
import { Decimal } from '@prisma/client/runtime/library';

import type { ApplicantProfile, LoanLimitsConfig, SurrogateFactValue } from '../types';
import { resolveFactGrid, type FactGridConfig } from './fact-grid';

const ONE_HUNDRED = new Decimal(100);

function toDecimalOrNull(value: string | number | null | undefined): Decimal | null {
  if (value === null || value === undefined || value === '') return null;
  try {
    const parsed = new Decimal(value);
    return parsed.isFinite() ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * The price of what this program finances: the unit on a mortgage program, the car on every
 * other. `undefined` when the applicant stated none.
 *
 * Keyed on the program's loan category, not on which details happen to be present, so a
 * mortgage program never caps against a car's price nor a car program against a unit's — the
 * category is the program's own data (Principle II), not a bank branch.
 */
export function financedAssetPriceFor(
  productCategory: string | undefined,
  profile: Pick<ApplicantProfile, 'carDetails' | 'mortgageDetails'>,
): Decimal | undefined {
  return productCategory === 'mortgage'
    ? profile.mortgageDetails?.propertyValueEGP
    : profile.carDetails?.carValueEGP;
}

/**
 * The scalar share the program states, or `null` when it states none or one outside (0, 100].
 * Read by the quote to freeze the share it applied (Principle I / A6).
 */
export function ltvPercentOf(
  loanLimits: Pick<LoanLimitsConfig, 'ltvCeilingPercent'> | undefined,
): Decimal | null {
  const percent = toDecimalOrNull(loanLimits?.ltvCeilingPercent);
  if (percent === null || percent.lessThanOrEqualTo(0) || percent.greaterThan(ONE_HUNDRED)) {
    return null;
  }
  return percent;
}

/**
 * The most this program will lend against this asset, or `null` when the pair does not apply.
 *
 * Rounded to the piastre like every other money figure the quote carries (Principle I).
 */
export function ltvCeilingFor(
  loanLimits: Pick<LoanLimitsConfig, 'ltvCeilingPercent'> | undefined,
  assetPriceEGP: Decimal | undefined,
): Decimal | null {
  const percent = ltvPercentOf(loanLimits);
  if (percent === null) return null;
  return ltvAmountFor(percent, assetPriceEGP);
}

/**
 * What a fact-keyed financed-share table says about this applicant.
 *
 * A SIBLING of `ltvCeilingFor` rather than a rewrite of it. The scalar path above is read by
 * every program that predates this and by any build that cannot read a grid, so it stays
 * byte-identical and keeps its own tests; this answers the newer question beside it.
 *
 * Four outcomes and not two, because "the bank states no table", "a row matched", "no row
 * matched and the bank said fall back" and "no row matched and the bank said refuse" are four
 * different things to do, and collapsing any pair of them is a silent decision on a customer.
 */
export type LtvByFactOutcome =
  | { kind: 'none' }
  | { kind: 'percent'; value: Decimal }
  | { kind: 'fallback' }
  | { kind: 'refused'; missingFactKeys: readonly string[] };

export function ltvByFactFor(args: {
  grid: FactGridConfig | undefined;
  facts: Readonly<Record<string, SurrogateFactValue>>;
  parentKeyByValue?: Readonly<Record<string, string>>;
}): LtvByFactOutcome {
  const { grid, facts, parentKeyByValue } = args;
  if (grid === undefined) return { kind: 'none' };

  const hit = resolveFactGrid({
    config: grid,
    facts,
    ...(parentKeyByValue !== undefined ? { parentKeyByValue } : {}),
  });

  if (!hit.matched) {
    // `reject` is a STATED refusal the bank chose, and it is what lets one row carry a
    // condition the rest of the table does not: a band whose only rows name a homeowner
    // refuses a renter IN THAT BAND and prices them in every other one.
    return hit.action === 'reject'
      ? { kind: 'refused', missingFactKeys: hit.missingFactKeys }
      : { kind: 'fallback' };
  }

  // The same window the scalar is held to. A share outside (0, 100] is not a share, and a
  // table that states one is not a table to guess from — hand it back to the scalar rather
  // than capping at a figure nobody wrote.
  if (hit.value.lessThanOrEqualTo(0) || hit.value.greaterThan(ONE_HUNDRED)) {
    return { kind: 'fallback' };
  }
  return { kind: 'percent', value: hit.value };
}

/** The share applied to a price, rounded to the piastre like every other money figure. */
export function ltvAmountFor(percent: Decimal, assetPriceEGP: Decimal | undefined): Decimal | null {
  const price = assetPriceEGP;
  if (price === undefined || !price.isFinite() || price.lessThanOrEqualTo(0)) return null;
  return price.mul(percent).div(ONE_HUNDRED).toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN);
}
