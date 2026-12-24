/**
 * ONE definition of "this stored row reads that fact".
 *
 * A fact key is named in four places, and until this file existed only one of them was
 * ever counted. `countReferences`'s `surrogate_fact` branch matched
 * `incomeAssumption.strategy === 'fact:<key>'` — but every one of the eleven predefined
 * products compiles to a PIPELINE, whose strategy is the constant `'steps'` and whose
 * fact keys live inside `steps[]` and `gates[]`. So for every product this platform
 * actually sells, the count was zero and the delete guard was decoration. CLAUDE.md has
 * carried that as "Found, not fixed" since v18.4.0; the surface count has since grown to
 * four.
 *
 * The four, and what each one is:
 *
 *   1. `bank_program.incomeAssumption.strategy = 'fact:<key>'` — a single-fact method.
 *   2. `bank_program.incomeAssumption.steps[]` / `gates[]` — a pipeline, via `factsReadBy`.
 *   3. `bank_program.incomeAssumption.additionalIncome.sources[].factKey` — the weighted
 *      other-income sources, which are per BANK and name facts of their own.
 *   4. `bank_program.loanLimits.maxLoanByFact.{factKey,columnFactKey}` and
 *      `maxLoanAdjustments[].whenFactKey` — the CAP side. This is the entire reader set of
 *      a cap-only product: `club_branch_cap` guesses no income at all, so its fact is
 *      named here and nowhere else.
 *
 * Plus the same two rule surfaces on `platform_enumeration.incomeRule`, which is where a
 * `surrogate_product`'s own calculation and a `program_name`'s grandfathered one live.
 *
 * WHY IT DELEGATES TO `factsReadBy` RATHER THAN WALKING THE STEPS ITSELF. That function is
 * the validator's own answer to the same question (`validateProductRule` refuses a rule
 * naming a fact the registry cannot serve), so sharing it means a new op that names a fact
 * cannot slip past the delete guard: the guard changes when the validator changes. A second
 * walk would be a second opinion, and the two would diverge exactly once — quietly, on the
 * op nobody remembered to add.
 *
 * `templateSpec` is deliberately NOT a surface. It is compiled into `incomeRule` in one
 * statement and the two cannot disagree, so scanning both would be two answers to one
 * question.
 *
 * `valueSources` is deliberately not one either, and the intuition that it is, is wrong:
 * its marker paths are keyed by STEP ID and OPTION CODE
 * (`incomeRule.stepParams.<stepId>.keyTable.<optionCode>.incomeEGP`), so detaching a fact
 * dangles no marker. Retiring an OPTION does, which is a different change.
 *
 * READS EVERY BLOB DEFENSIVELY. These are `Json` columns: anything could be in one, and an
 * unreadable blob must count as NO reader rather than throw on a list read — the posture
 * `readsAFactWithNoTable` already takes in the repository.
 */
import { asProgramConditions, factsReadByConditions } from './program-conditions';
import { asProgramCases, factsReadByCases } from './program-cases';
import { additionalIncomeFactKeys } from './additional-income';
import { factsReadBy } from './product-rule';
import type { ProductRule } from './product-rule';
import { SURROGATE_FACTS_BY_STRATEGY } from './surrogate-fact-bindings';
import {
  CAR_DOWN_PAYMENT_FACT_KEY,
  CAR_MODEL_YEAR_FACT_KEY,
  CAR_PRICE_FACT_KEY,
  DERIVED_FACT_INPUTS,
  isGridOnlyFactKey,
} from './car-details';
import { MORTGAGE_UNIT_VALUE_FACT_KEY } from './mortgage-details';
import { factKeyOf } from '../types';

/** Where a fact key was found, and what an operator would have to open to remove it. */
export type FactReaderSource =
  | 'bank_program'
  | 'bank_program_cap'
  /**
   * A rate grid (`pricing.rateByFact`) or a vehicle term ceiling (`tenor.maxMonthsByFact`).
   *
   * Reported apart from the other two for the reason they are reported apart from each
   * other: a refusal has to name the screen an operator must go and change, and these live
   * on the pricing and requirements steps rather than the income one.
   */
  | 'bank_program_grid'
  /**
   * Feature 013 — one of the program's own eligibility conditions. Take the answer away and
   * the condition fails for everyone: every applicant is refused by this bank.
   */
  | 'bank_program_condition'
  | 'surrogate_product'
  | 'program_name';

export interface FactReader {
  source: FactReaderSource;
  /** `programCode` for a bank program, `platform_enumeration.key` for a stored rule. */
  ref: string;
}

/** One row of either scan, in the shape the repository selects it. */
export interface FactReaderProgramRow {
  programCode: string;
  incomeAssumption: unknown;
  loanLimits: unknown;
  /**
   * `pricing.rateByFact`'s axes and `tenor.maxMonthsByFact`'s.
   *
   * REQUIRED, deliberately, even though `unknown` accepts anything: a call site that forgets
   * to SELECT these columns is exactly the failure this surface exists to close — the reader
   * would report nothing and the guard would pass while a live program went on reading the
   * fact. Optional here, TypeScript says nothing; required, it names every caller.
   */
  pricing: unknown;
  tenor: unknown;
  /**
   * `fees.carInsuranceRateByFact`'s axes — the deposit band at which the bank demands
   * comprehensive cover on the car.
   *
   * REQUIRED for the reason the two above are. A cost table is still a reader: its axis is
   * an answer a live programme keys a figure off, and a fact deleted out from under it makes
   * every cell miss, which reads as "no cover required" — a disclosure that silently stops
   * being made is worse than one that errors.
   */
  fees: unknown; /**
   * Feature 013 — the program's eligibility conditions. REQUIRED for the reason the three
   * above are: a call site that forgets to SELECT it would report a fact no program reads
   * while a condition on it refuses every applicant who cannot answer it.
   */
  conditions: unknown;
  /** v36.4.0 — the program's cases; asked, never required. Optional: absent = none. */
  cases?: unknown;
  /**
   * v37.10.0 — the program's loan category. Read for ONE thing: what a financed share is a
   * share OF — the unit's value on a mortgage program, the car's price on every other
   * (`financedShareInputs`). Absent reads as "not a mortgage", which is what every row was
   * before the field existed.
   */
  productCategory?: string;
}

export interface FactReaderRuleRow {
  /** `surrogate_product` or `program_name`. */
  type: string;
  key: string;
  incomeRule: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * A raw blob narrowed to the shape `factsReadBy` can walk, or `null`.
 *
 * `factsReadBy` iterates `rule.steps ?? []` with `for…of`, which THROWS on a non-array —
 * and a hand-edited or half-migrated blob is exactly where a non-array turns up. The
 * arrays are checked here so the walk itself stays the pure, total function it is.
 */
function asWalkableRule(raw: unknown): ProductRule | null {
  if (!isRecord(raw)) return null;
  if (raw.steps !== undefined && !Array.isArray(raw.steps)) return null;
  if (raw.gates !== undefined && !Array.isArray(raw.gates)) return null;
  return raw as unknown as ProductRule;
}

/**
 * Every fact key an income rule reads — a bank program's or a stored catalog/product one.
 *
 * Covers all three rule-side surfaces: the strategy token (both token families, so the four
 * frozen built-in methods are counted too), the pipeline's steps and gates, and the
 * per-bank additional-income sources.
 */
export function factsReadByIncomeRule(raw: unknown): Set<string> {
  const keys = new Set<string>();
  if (!isRecord(raw)) return keys;

  if (typeof raw.strategy === 'string') {
    const named = factKeyOf(raw.strategy);
    if (named !== null) keys.add(named);
    // A built-in method names its fact through the frozen spec table rather than through
    // the token. `byMilitaryGrade` reads `military_grade`, and live offers still carry it.
    for (const fact of SURROGATE_FACTS_BY_STRATEGY[raw.strategy] ?? []) keys.add(fact);
  }

  const rule = asWalkableRule(raw);
  if (rule !== null) for (const key of factsReadBy(rule)) keys.add(key);

  if (isRecord(raw.additionalIncome)) {
    const sources = (raw.additionalIncome as { sources?: unknown }).sources;
    if (Array.isArray(sources)) {
      for (const key of additionalIncomeFactKeys(
        raw.additionalIncome as unknown as Parameters<typeof additionalIncomeFactKeys>[0],
      )) {
        keys.add(key);
      }
    }
  }

  return keys;
}

/**
 * Every fact key the CAP side of a bank program reads.
 *
 * Separate from the rule because it is a separate column and, for a cap-only product,
 * the only one: nothing about `loanLimits` passes through an income rule.
 */
export function factsReadByLoanLimits(raw: unknown, productCategory?: string): Set<string> {
  const keys = new Set<string>();
  if (!isRecord(raw)) return keys;

  const table = raw.maxLoanByFact;
  if (isRecord(table)) {
    if (typeof table.factKey === 'string' && table.factKey !== '') keys.add(table.factKey);
    if (typeof table.columnFactKey === 'string' && table.columnFactKey !== '') {
      keys.add(table.columnFactKey);
    }
  }

  if (Array.isArray(raw.maxLoanAdjustments)) {
    for (const adjustment of raw.maxLoanAdjustments) {
      if (!isRecord(adjustment)) continue;
      if (typeof adjustment.whenFactKey === 'string' && adjustment.whenFactKey !== '') {
        keys.add(adjustment.whenFactKey);
      }
    }
  }

  // The two fact-keyed tables that also live on `loanLimits`: the financed share and the
  // per-band floor. Reported here for the reason `factsReadByPricing` writes out below — an
  // axis no reader names is invisible to the narrowing rule, the check script, the
  // fact-delete guard and the untick guard at the same time.
  for (const key of gridAxisKeys(raw.ltvCeilingByFact)) keys.add(key);
  for (const key of gridAxisKeys(raw.minAmountByFact)) keys.add(key);

  // THE FINANCED SHARE reads the car's figures whatever its table is keyed on: the ceiling is a
  // share OF THE PRICE (`ltv-ceiling.ts#ltvAmountFor`, which caps nothing without one), and the
  // amount it caps is the price less the deposit. Until v32.0.0 both were fixed questions, asked
  // on every car program, so nothing had to say a programme read them; since then a car program
  // asks them because it ticked them or because a programme reads them — and this is the read.
  //
  // v37.10.0 — on a MORTGAGE program the share is of the unit's value instead, and the amount
  // it caps is the amount asked: the unit's value is the one answer it reads.
  if (
    (raw.ltvCeilingPercent !== undefined && raw.ltvCeilingPercent !== null) ||
    isRecord(raw.ltvCeilingByFact)
  ) {
    for (const key of financedShareInputs(productCategory)) keys.add(key);
  }

  return keys;
}

/**
 * The answers a financed share reads, by what the program finances: the unit's value on a
 * mortgage program (v37.10.0), the car's price and deposit on every other. One place, so the
 * question-scope rule, the check script and the delete/untick guards agree on it.
 */
export function financedShareInputs(productCategory: string | undefined): readonly string[] {
  return productCategory === 'mortgage'
    ? [MORTGAGE_UNIT_VALUE_FACT_KEY]
    : [CAR_PRICE_FACT_KEY, CAR_DOWN_PAYMENT_FACT_KEY];
}

/**
 * Every fact key a bank program's PRICING reads — the axes of its rate grid.
 *
 * A third surface, and the reason it exists is the hazard it closes. `narrowingScopeFor`,
 * `check:question-scope`, the fact-delete guard and the operator's untick guard all derive
 * "what does this program need" from the reader functions in this file. A grid axis that no
 * reader reports is INVISIBLE to all four at once: the question is narrowed out of the
 * served questionnaire, the check script reports clean while it happens, and the fact can
 * then be deleted or unticked out from under a live program.
 *
 * Closed here, at the seam, rather than at each of the four — that is the property this
 * file's header claims, and it is only true while every surface is in it.
 */
export function factsReadByPricing(raw: unknown): Set<string> {
  if (!isRecord(raw)) return new Set<string>();
  const keys = gridAxisKeys(raw.rateByFact);
  for (const key of gridAxisKeys(raw.interestFreeYearsByFact)) keys.add(key);
  return keys;
}

/** Every fact key a bank program's TENOR ceiling, floor and vehicle-age refusal read. */
export function factsReadByTenor(raw: unknown): Set<string> {
  if (!isRecord(raw)) return new Set<string>();
  const keys = gridAxisKeys(raw.maxMonthsByFact);
  for (const key of gridAxisKeys(raw.minMonthsByFact)) keys.add(key);
  for (const key of gridAxisKeys(raw.maxVehicleAgeYearsByFact)) keys.add(key);
  for (const key of gridAxisKeys(raw.maxCarAgeAtEndYearsByFact)) keys.add(key);
  // The age table's VALUE is compared with the car's age, which the engine derives from the
  // model year — no axis names it, so without this line the model year was invisible to every
  // guard and the refusal quietly skipped for anyone who left it blank.
  if (isRecord(raw.maxVehicleAgeYearsByFact) || isRecord(raw.maxCarAgeAtEndYearsByFact)) {
    keys.add(CAR_MODEL_YEAR_FACT_KEY);
  }
  return keys;
}

/**
 * Every fact key a bank program's FEES read — today, the car-cover table's axes.
 *
 * A fourth surface for the reason the third exists, and the reason is not that this table
 * changes a price: it does not. It is that all four guards derive "what does this program
 * need" from this file, and a cost keyed on an answer needs that answer as surely as a rate
 * does. Left out, the deposit question could be narrowed away or the fact deleted, every
 * cell would miss, and the programme would quietly go back to disclosing nothing — the one
 * failure this feature exists to end.
 */
export function factsReadByFees(raw: unknown): Set<string> {
  if (!isRecord(raw)) return new Set<string>();
  const keys = gridAxisKeys(raw.carInsuranceRateByFact);
  // The cover is a rate OF THE CAR'S PRICE (`car-insurance.ts`), whatever the grid is keyed on —
  // read, for the reason the financed share above is.
  if (isRecord(raw.carInsuranceRateByFact)) keys.add(CAR_PRICE_FACT_KEY);
  return keys;
}

/**
 * The axes of one grid, with the ones the engine computes for itself replaced by the answers
 * they are computed from.
 *
 * `car_down_payment_percent`, `car_age_years` and `tenor_months` are derived per quote and
 * have no question behind them, so reporting them would have the narrowing rule demand a
 * question that does not exist and the delete guard defend a registry row that was never
 * created. Dropping them outright hid what they read, though: a rate grid keyed on the
 * down-payment share needs the car's price and the deposit answered, and a product-only car
 * name served the deposit and never the price — the share was never computed and every rate
 * grid keyed on it refused (NO_RATE_FOR_ANSWER on all four `car_buyers_program` programmes,
 * 2026-10-13). So a derived axis reports its inputs (`DERIVED_FACT_INPUTS`); `tenor_months`
 * has none — the platform supplies the term.
 */
function gridAxisKeys(raw: unknown): Set<string> {
  const keys = new Set<string>();
  if (!isRecord(raw) || !Array.isArray(raw.axes)) return keys;
  const cells = Array.isArray(raw.cells) ? raw.cells : [];
  for (const [index, axis] of raw.axes.entries()) {
    if (!isRecord(axis)) continue;
    const key = axis.factKey;
    if (typeof key !== 'string' || key === '') continue;
    // An axis no cell keys is never consulted — every cell is a wildcard there — so it reads
    // nothing (v37.0.0: the car pricing card carries the fuel axis on every grid, and a card
    // with no electric exception must not make "gas or electric?" asked).
    const keyed = cells.some(
      (cell) => isRecord(cell) && Array.isArray(cell.keys) && cell.keys[index] !== null && cell.keys[index] !== undefined,
    );
    if (!keyed) continue;
    if (isGridOnlyFactKey(key)) {
      for (const input of DERIVED_FACT_INPUTS[key] ?? []) keys.add(input);
      continue;
    }
    keys.add(key);
  }
  return keys;
}

/** Every one of a bank program's surfaces, as one set. */
export function factsReadByProgram(row: {
  incomeAssumption: unknown;
  loanLimits: unknown;
  /** Required for the reason `FactReaderProgramRow`'s are. */
  pricing: unknown;
  tenor: unknown;
  fees: unknown;
  /** What the financed share is a share of (`financedShareInputs`). */
  productCategory?: string;
}): Set<string> {
  const keys = factsReadByIncomeRule(row.incomeAssumption);
  for (const key of factsReadByLoanLimits(row.loanLimits, row.productCategory)) keys.add(key);
  for (const key of factsReadByPricing(row.pricing)) keys.add(key);
  for (const key of factsReadByTenor(row.tenor)) keys.add(key);
  for (const key of factsReadByFees(row.fees)) keys.add(key);
  return keys;
}

/**
 * Feature 012 — WHERE in a bank programme each fact is read, one surface per table.
 *
 * The finer-grained sibling of `factsReadByProgram`, for the question screen's "Used by"
 * readout and the required-if-read rule. It does not replace the coarse readers above: the
 * delete and untick guards keep their own, unchanged, so this file's four-guard property is
 * not re-derived by a second walk. Pass the programme's EFFECTIVE tables (after
 * `effectivePlan*`), exactly as `narrowingScopeFor` and `surrogateFactReaders` do.
 */
export type FactSurface =
  | 'income_rule'
  | 'additional_income'
  | 'cap'
  | 'cap_adjustment'
  | 'financed_share'
  | 'min_amount'
  | 'rate_grid'
  | 'max_term'
  | 'min_term'
  | 'vehicle_age'
  | 'car_cover'
  /** Feature 013 — a program eligibility condition. Always refuses when unanswered. */
  | 'condition';

export interface FactSurfaceRead {
  readonly surface: FactSurface;
  /**
   * TRUE when an UNANSWERED fact refuses the quote outright: a table whose bank chose
   * `onNoMatch: 'reject'`. A missing answer there is a `fact_not_answered` miss, and the
   * miss is the bank's refusal — so leaving an optional question blank silently loses the
   * applicant every such programme (feature 012, audit gap G4).
   */
  readonly refusesWhenUnanswered: boolean;
}

export function factSurfacesOfProgram(row: FactReaderProgramRow): Map<string, FactSurfaceRead[]> {
  const out = new Map<string, FactSurfaceRead[]>();
  const add = (key: string, surface: FactSurface, refusesWhenUnanswered = false): void => {
    const list = out.get(key) ?? [];
    if (!list.some((r) => r.surface === surface)) list.push({ surface, refusesWhenUnanswered });
    else if (refusesWhenUnanswered) {
      const i = list.findIndex((r) => r.surface === surface);
      list[i] = { surface, refusesWhenUnanswered: true };
    }
    out.set(key, list);
  };
  const grid = (raw: unknown, surface: FactSurface): void => {
    const refuses = isRecord(raw) && raw.onNoMatch === 'reject';
    for (const key of gridAxisKeys(raw)) add(key, surface, refuses);
    // An engine-DERIVED axis (the deposit share, the car's age) is read through the answers
    // it is computed from, so those are the questions this table needs. Not a refusal on a
    // blank: the inputs behind a derived key are asked as their own required questions.
    if (isRecord(raw) && Array.isArray(raw.axes)) {
      const cells = Array.isArray(raw.cells) ? raw.cells : [];
      for (const [index, axis] of raw.axes.entries()) {
        if (!isRecord(axis) || typeof axis.factKey !== 'string') continue;
        const keyed = cells.some(
          (cell) => isRecord(cell) && Array.isArray(cell.keys) && cell.keys[index] !== null && cell.keys[index] !== undefined,
        );
        if (!keyed) continue;
        for (const input of DERIVED_FACT_INPUTS[axis.factKey] ?? []) add(input, surface);
      }
    }
  };

  const additional = isRecord(row.incomeAssumption)
    ? factsReadByIncomeRule({ additionalIncome: row.incomeAssumption.additionalIncome })
    : new Set<string>();
  for (const key of factsReadByIncomeRule(row.incomeAssumption)) {
    add(key, additional.has(key) ? 'additional_income' : 'income_rule');
  }

  if (isRecord(row.loanLimits)) {
    const limits = row.loanLimits;
    const table = limits.maxLoanByFact;
    if (isRecord(table)) {
      const refuses = table.onNoMatch === 'reject';
      for (const k of [table.factKey, table.columnFactKey]) {
        if (typeof k === 'string' && k !== '') add(k, 'cap', refuses);
      }
    }
    if (Array.isArray(limits.maxLoanAdjustments)) {
      for (const adjustment of limits.maxLoanAdjustments) {
        if (
          isRecord(adjustment) &&
          typeof adjustment.whenFactKey === 'string' &&
          adjustment.whenFactKey !== ''
        ) {
          add(adjustment.whenFactKey, 'cap_adjustment');
        }
      }
    }
    grid(limits.ltvCeilingByFact, 'financed_share');
    // The flat financed share is a share OF THE PRICE the applicant states — the unit's value
    // on a mortgage program (v37.10.0).
    if (typeof limits.ltvCeilingPercent === 'string' && limits.ltvCeilingPercent !== '') {
      for (const input of financedShareInputs(row.productCategory)) {
        add(input, 'financed_share');
      }
    }
    grid(limits.minAmountByFact, 'min_amount');
  }
  if (isRecord(row.pricing)) {
    grid(row.pricing.rateByFact, 'rate_grid');
    grid(row.pricing.interestFreeYearsByFact, 'rate_grid');
  }
  if (isRecord(row.tenor)) {
    grid(row.tenor.maxMonthsByFact, 'max_term');
    grid(row.tenor.minMonthsByFact, 'min_term');
    grid(row.tenor.maxVehicleAgeYearsByFact, 'vehicle_age');
    if (isRecord(row.tenor.maxVehicleAgeYearsByFact)) add(CAR_MODEL_YEAR_FACT_KEY, 'vehicle_age');
  }
  if (isRecord(row.fees)) grid(row.fees.carInsuranceRateByFact, 'car_cover');
  // An unanswered criterion does not match, so a condition always refuses on a blank.
  for (const key of factsReadByConditions(asProgramConditions(row.conditions))) {
    add(key, 'condition', true);
  }
  // A case never refuses on a blank: an applicant who skips its question is priced by the
  // program. Asked, not required.
  for (const key of factsReadByCases(asProgramCases(row.cases))) add(key, 'condition');
  return out;
}

/** The facts whose absence refuses this programme's quote — see `refusesWhenUnanswered`. */
export function factsRefusingWhenUnanswered(row: FactReaderProgramRow): Set<string> {
  const keys = new Set<string>();
  for (const [key, reads] of factSurfacesOfProgram(row)) {
    if (reads.some((r) => r.refusesWhenUnanswered)) keys.add(key);
  }
  return keys;
}

/**
 * Everything that reads one fact key, across every surface.
 *
 * Reported as a LIST of references rather than a count, because a refusal has to name what
 * an operator must go and change — "in use by 3" sends them hunting. The two program
 * surfaces are reported apart for the same reason: the income rule is edited in the
 * program's income step, the cap table in its limits step.
 */
export function factReaders(
  factKey: string,
  rows: {
    programs: readonly FactReaderProgramRow[];
    rules: readonly FactReaderRuleRow[];
  },
): FactReader[] {
  const readers: FactReader[] = [];

  for (const program of rows.programs) {
    if (factsReadByIncomeRule(program.incomeAssumption).has(factKey)) {
      readers.push({ source: 'bank_program', ref: program.programCode });
    }
    if (factsReadByLoanLimits(program.loanLimits, program.productCategory).has(factKey)) {
      readers.push({ source: 'bank_program_cap', ref: program.programCode });
    }
    if (
      factsReadByPricing(program.pricing).has(factKey) ||
      factsReadByTenor(program.tenor).has(factKey) ||
      factsReadByFees(program.fees).has(factKey)
    ) {
      readers.push({ source: 'bank_program_grid', ref: program.programCode });
    }
    if (factsReadByConditions(asProgramConditions(program.conditions)).includes(factKey)) {
      readers.push({ source: 'bank_program_condition', ref: program.programCode });
    }
    if (factsReadByCases(asProgramCases(program.cases)).includes(factKey)) {
      readers.push({ source: 'bank_program_condition', ref: program.programCode });
    }
  }

  for (const rule of rows.rules) {
    if (!factsReadByIncomeRule(rule.incomeRule).has(factKey)) continue;
    readers.push({
      source: rule.type === 'surrogate_product' ? 'surrogate_product' : 'program_name',
      ref: rule.key,
    });
  }

  return readers;
}
