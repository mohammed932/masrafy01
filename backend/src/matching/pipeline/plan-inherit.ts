/**
 * The PLAN tables a surrogate product hands down, and the one field that decides whose apply.
 *
 * Pure module: no Nest, no Prisma, no clock (Constitution Principle V).
 *
 * ─── What a plan is ───────────────────────────────────────────────────────────
 *
 * One row of a bank's auto card: "20% down → 10% a year, 6–60 months, we finance 80%, and
 * not under a million." Four figures against one axis — the share the customer puts down —
 * and every one of them is a `FactGridConfig` the engine already prices from. Nothing here
 * invents a shape; it decides which copy of those four a programme reads.
 *
 * ─── Why an explicit selector and NOT "blank inherits" ────────────────────────
 *
 * `tenor-inherit.ts` inherits the two months when a programme states neither, and that is
 * safe there for a reason that does NOT transfer: `minMonths`/`maxMonths` were both REQUIRED
 * until v29.1.0, so "states neither" was an unreachable state and could be given a new
 * meaning for free.
 *
 * The grids are not in that position. `tenor.maxMonthsByFact` is optional today and a blank
 * one already means something — its own docstring says so: *"a blank grid there is a stated
 * 'this bank does not cap by that', not 'nobody has said yet'"*. Overloading it would mean
 * that the day an operator first types a table on a product, every programme under it
 * silently starts reading a ceiling it never had, and no screen would have said so.
 *
 * So the programme says which it means. `plansSource` does not describe the grids — it
 * selects whose apply — which puts it in the same category as `incomeAssumption.amounts`,
 * and it is read the same way: **ABSENT reads as `'own'`**, because every row written before
 * this field existed carries its own figures and the absent case must change nothing.
 *
 * It is also what makes the product column safe to exist at all. `down_payment_income` is
 * sold under TWO catalog names — the down-payment programmes and Green Finance, which
 * finances a solar install and an e-bike. A car-price financed-share table that reached
 * every programme by default would reach those two. Under a selector they never opt in.
 */

import type { FactGridConfig } from './fact-grid';
import type { FeesConfig, LoanLimitsConfig, PricingConfig, TenorConfig } from '../types';

/**
 * The six tables a product can state, each independently optional.
 *
 * Independently, and not both-or-neither like `TenorDefaults`: those two months are ONE
 * range and a half-stated pair is a range nobody set, where these six are six separate
 * statements. A product that states a rate table and no floor has said one thing and
 * declined to say another.
 *
 * The sixth is the cover the bank demands on the car (`carInsuranceRateByFact`, a percent of
 * the car's price per policy year). It belongs on this list and not beside the fee scalars
 * because it is keyed on the same axis as the five above — the deposit — and an operator
 * reads all six as one row of one card: "20% down → 10% a year, 6–60 months, we finance 80%,
 * not under a million, and you insure it at 1%."
 */
export interface PlanDefaults {
  readonly rateByFact?: FactGridConfig;
  readonly minMonthsByFact?: FactGridConfig;
  readonly maxMonthsByFact?: FactGridConfig;
  readonly ltvCeilingByFact?: FactGridConfig;
  readonly minAmountByFact?: FactGridConfig;
  readonly carInsuranceRateByFact?: FactGridConfig;
  /** The car's age at the end of the loan, in years (2026-11-20) — a term cap. */
  readonly maxCarAgeAtEndYearsByFact?: FactGridConfig;
  /** Interest-free years (v37.0.0) — a term inside them is priced at 0%. */
  readonly interestFreeYearsByFact?: FactGridConfig;
  /** The oldest the car may be today, in years (v37.0.0) — older is refused. */
  readonly maxVehicleAgeYearsByFact?: FactGridConfig;
}

/**
 * The car pricing card's axes, in the order the grid ranks them (v37.0.0): the deposit band,
 * then a brand, then the fuel, then the brand's category. An earlier axis outranks every later
 * one together, so a brand exception beats electric, electric beats a category, and all three
 * beat the plain row.
 */
export const CAR_PRICING_AXES = [
  { factKey: 'car_down_payment_percent' },
  { factKey: 'what_brand_is_the_car' },
  { factKey: 'car_fuel_type' },
  { factKey: 'what_brand_is_the_car', via: 'parentClass' },
] as const;

/**
 * The same card once a line names a car MODEL (v37.2.0): the model as the second axis, so it
 * outranks everything after it — per figure a model (with a fuel, then alone) beats a brand, which
 * beats a category. The card writes these five axes only when a line names a model, so every
 * table written before stays on the four above, unchanged.
 */
export const CAR_PRICING_AXES_WITH_MODEL = [
  { factKey: 'car_down_payment_percent' },
  { factKey: 'what_model_is_the_car' },
  { factKey: 'what_brand_is_the_car' },
  { factKey: 'car_fuel_type' },
  { factKey: 'what_brand_is_the_car', via: 'parentClass' },
] as const;

export const PLANS_SOURCES = ['product', 'own'] as const;
export type PlansSource = (typeof PLANS_SOURCES)[number];

/** The slot names, derived once so no caller hand-types the list. */
const PLAN_SLOTS = [
  'rateByFact',
  'minMonthsByFact',
  'maxMonthsByFact',
  'ltvCeilingByFact',
  'minAmountByFact',
  'carInsuranceRateByFact',
  'maxCarAgeAtEndYearsByFact',
  'interestFreeYearsByFact',
  'maxVehicleAgeYearsByFact',
] as const satisfies ReadonlyArray<keyof PlanDefaults>;

/**
 * Which copy this programme reads. ABSENT IS `'own'` — see the header.
 *
 * An unknown string is also `'own'`, and deliberately: a value this build does not recognise
 * must not be read as "take somebody else's figures".
 */
export function plansSourceOf(raw: unknown): PlansSource {
  return raw === 'product' ? 'product' : 'own';
}

export function inheritsProductPlans(raw: unknown): boolean {
  return plansSourceOf(raw) === 'product';
}

/**
 * Read a product's stored `planDefaults` blob, or `undefined` when it states none.
 *
 * The ONE place the blob is given a shape. A slot that is not grid-shaped is DROPPED rather
 * than throwing, and a blob with no usable slot reads as absent — the `asTenorDefaults`
 * posture, for the same reason: this runs inside the map every quote is built from, and
 * refusing to build the book because one product's column is malformed would take down every
 * other bank with it.
 *
 * Validation of what is INSIDE a grid is the save path's (`validateFactGrid`). This only
 * decides whether there is a grid here at all.
 */
export function asPlanDefaults(raw: unknown): PlanDefaults | undefined {
  if (raw === null || typeof raw !== 'object') return undefined;
  const source = raw as Record<string, unknown>;
  const out: Record<string, FactGridConfig> = {};
  for (const slot of PLAN_SLOTS) {
    const grid = source[slot];
    if (!isGridShaped(grid)) continue;
    out[slot] = grid;
  }
  return Object.keys(out).length === 0 ? undefined : (out as PlanDefaults);
}

function isGridShaped(raw: unknown): raw is FactGridConfig {
  if (raw === null || typeof raw !== 'object') return false;
  const grid = raw as { axes?: unknown; cells?: unknown };
  return Array.isArray(grid.axes) && grid.axes.length > 0 && Array.isArray(grid.cells);
}

/**
 * The four merges, one per blob the plan tables live in.
 *
 * Each returns the SAME object when nothing is inherited — the convention this module's
 * sibling follows throughout, and what keeps the common path allocation-free for the 262
 * programmes that state their own.
 *
 * A stated grid on the programme ALWAYS wins, even under `plansSource: 'product'`. The two
 * are not in conflict: a programme that took the product's plans and then typed its own rate
 * has stated the rate and inherited the rest, which is the per-column three-state the admin
 * renders. `'own'` with no grid is the explicit opt-out.
 */
export function effectivePlanPricing(
  pricing: PricingConfig,
  source: unknown,
  defaults: PlanDefaults | undefined,
): PricingConfig {
  if (!inheritsProductPlans(source) || defaults === undefined) return pricing;
  const rate = pricing.rateByFact ?? defaults.rateByFact;
  const free = pricing.interestFreeYearsByFact ?? defaults.interestFreeYearsByFact;
  if (rate === pricing.rateByFact && free === pricing.interestFreeYearsByFact) return pricing;
  return {
    ...pricing,
    ...(rate !== undefined ? { rateByFact: rate } : {}),
    ...(free !== undefined ? { interestFreeYearsByFact: free } : {}),
  };
}

export function effectivePlanTenor(
  tenor: TenorConfig,
  source: unknown,
  defaults: PlanDefaults | undefined,
): TenorConfig {
  if (!inheritsProductPlans(source) || defaults === undefined) return tenor;
  const max = tenor.maxMonthsByFact ?? defaults.maxMonthsByFact;
  const min = tenor.minMonthsByFact ?? defaults.minMonthsByFact;
  const ageAtEnd = tenor.maxCarAgeAtEndYearsByFact ?? defaults.maxCarAgeAtEndYearsByFact;
  const ageNow = tenor.maxVehicleAgeYearsByFact ?? defaults.maxVehicleAgeYearsByFact;
  if (
    max === tenor.maxMonthsByFact &&
    min === tenor.minMonthsByFact &&
    ageAtEnd === tenor.maxCarAgeAtEndYearsByFact &&
    ageNow === tenor.maxVehicleAgeYearsByFact
  ) {
    return tenor;
  }
  return {
    ...tenor,
    ...(max !== undefined ? { maxMonthsByFact: max } : {}),
    ...(min !== undefined ? { minMonthsByFact: min } : {}),
    ...(ageAtEnd !== undefined ? { maxCarAgeAtEndYearsByFact: ageAtEnd } : {}),
    ...(ageNow !== undefined ? { maxVehicleAgeYearsByFact: ageNow } : {}),
  };
}

export function effectivePlanLoanLimits(
  loanLimits: LoanLimitsConfig,
  source: unknown,
  defaults: PlanDefaults | undefined,
): LoanLimitsConfig {
  if (!inheritsProductPlans(source) || defaults === undefined) return loanLimits;
  const ltv = loanLimits.ltvCeilingByFact ?? defaults.ltvCeilingByFact;
  const floor = loanLimits.minAmountByFact ?? defaults.minAmountByFact;
  if (ltv === loanLimits.ltvCeilingByFact && floor === loanLimits.minAmountByFact) {
    return loanLimits;
  }
  return {
    ...loanLimits,
    ...(ltv !== undefined ? { ltvCeilingByFact: ltv } : {}),
    ...(floor !== undefined ? { minAmountByFact: floor } : {}),
  };
}

/**
 * The car's cover, merged the way the other three are.
 *
 * Its own function rather than a line inside `effectivePlanLoanLimits`, because the table
 * lives on `fees` — it is a cost the customer pays an insurer, not a ceiling on what the
 * bank will lend — and a merge that reached across two blobs would be the one place a
 * reader could not find by looking at the field.
 */
export function effectivePlanFees(
  fees: FeesConfig,
  source: unknown,
  defaults: PlanDefaults | undefined,
): FeesConfig {
  if (!inheritsProductPlans(source) || defaults?.carInsuranceRateByFact === undefined) {
    return fees;
  }
  if (fees.carInsuranceRateByFact !== undefined) return fees;
  return { ...fees, carInsuranceRateByFact: defaults.carInsuranceRateByFact };
}
