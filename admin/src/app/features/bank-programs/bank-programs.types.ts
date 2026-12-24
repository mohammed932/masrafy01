import type { FactGridConfig } from '@shared/ui/fact-grid.rules';
import type { ProgramCase } from './form/program-cases.rules';
/**
 * TypeScript types mirroring the backend bank-program contract.
 * Decimals transported as canonical strings (research.md R1).
 */

import type { EnumerationMember } from '@core/platform-enumerations/platform-enumerations.types';
import type { LoanCategory } from '@core/loan-category';
// The cap table's own types live beside the control that edits them, and that module imports
// nothing — so this direction is the only one, and there is one declaration of the shape
// rather than a wire echo free to drift from it.
import type { MaxLoanByFactRow, ProductCapShape } from '@shared/ui/max-loan-by-fact.rules';

export type ProgramType = 'income_proof' | 'income_surrogate';

export interface DerivationChain {
  sourceRatePercent: string;
  deltaPercent: string;
  reason: string;
}

export interface RateBandValue {
  value: string;
  derivation?: DerivationChain;
}

export type RateBandMap = Record<string, RateBandValue>;

export interface TenorConfig {
  /**
   * ABSENT on both means this program states no duration of its own and reads the surrogate
   * product's. Optional rather than nullable: `null` is refused by the server's DTO, and the
   * save path OMITS the pair rather than sending a spelling that would be rejected.
   *
   * Never one without the other — that is a range neither the bank nor the product stated,
   * and both the form's cross-field validator and the server refuse it.
   */
  minMonths?: number;
  maxMonths?: number;
  maxMonthsByEmploymentType?: Record<string, number>;
  /** The vehicle term ceiling, mirroring the backend — authored by the same editor. */
  maxMonthsByFact?: FactGridConfig;
  /** The term floor against the same answers. Composed by `max`, so it only raises. */
  minMonthsByFact?: FactGridConfig;
  /**
   * The oldest a used car may be, in years, against the same answers. No wizard editor yet —
   * same footing as `ltvCeilingByFact` / `minAmountByFact` before it — but typed here so the
   * field rides through `carriedKeysOf`'s generic spread with the type saying what is
   * actually in the object, rather than silently narrower than the runtime blob.
   */
  maxVehicleAgeYearsByFact?: FactGridConfig;
  /** The oldest the car may be when the loan ends, in years — cuts the term to fit. */
  maxCarAgeAtEndYearsByFact?: FactGridConfig;
}

export interface LoanLimitsConfig {
  /**
   * ABSENT on both means this program states no loan size of its own and reads the surrogate
   * product's, exactly as the two months on `TenorConfig` above do. Optional rather than
   * nullable: `null` is refused by the server's DTO, and the save path OMITS the pair rather
   * than sending a spelling that would be rejected.
   *
   * Never one without the other — that is a range neither the bank nor the product stated,
   * and the step verdict and the server both refuse it.
   */
  minAmountEGP?: string;
  maxAmountEGP?: string;
  maxByCDTier?: Array<{ minCDValueEGP: string; maxAmountEGP: string }>;
  maxByPropertyType?: Record<string, string>;
  maxByTransferType?: Record<string, string>;
  maxByEmploymentType?: Record<string, string>;
  maxTopUpEGP?: string;
  ltvCeilingPercent?: string;
  /** The financed share keyed by the applicant's answers. Read before the scalar above. */
  ltvCeilingByFact?: FactGridConfig;
  /** The program's floor keyed by the same answers. Composed by `max`, so it only raises. */
  minAmountByFact?: FactGridConfig;
  minDownPaymentPercent?: string;
  qualitativeReviewMaxEGP?: string;
  otherCitiesMaxEGP?: string;
  /**
   * The program's maximum loan keyed by an answer — the second table nine bank sheets print
   * under "Loan Amount — Maximum". The general form of the three fixed `maxBy…` axes above,
   * which cannot reach a city, a school type, a branch or a company coding.
   *
   * Shape mirrors the backend `MaxLoanByFactConfig`; the editor owns the type
   * (`shared/ui/max-loan-by-fact-editor.component.ts`) and this is the wire echo of it.
   */
  maxLoanByFact?: {
    factKey: string;
    columnFactKey?: string;
    /**
     * Whether a row / column key is the answer's OWN option code, or the class it is filed
     * under. Absent reads as `'answer'`, which is what every table written before the class
     * axis existed means.
     *
     * Load-bearing on the wire even though the operator rarely touches it: ABK's doctors cap
     * is keyed by `city_tier_*`, three classes standing in for twenty-seven governorates, and
     * a save that dropped this field would leave the table matching raw governorate codes,
     * finding no row, and falling through to `onNoMatch`.
     */
    rowVia?: 'answer' | 'parentClass';
    columnVia?: 'answer' | 'parentClass';
    rows: Array<{
      rowKey?: string;
      fromInclusive?: string;
      toExclusive?: string | null;
      /** Feature 013 (Loan Engine): "more than" / "at most" edges. */
      fromExclusive?: string;
      toInclusive?: string;
      columnKey?: string;
      maxAmountEGP: string;
    }>;
    onNoMatch: 'useProgramMax' | 'reject';
  };
  /**
   * Adjustments that act on the CAP rather than on the income — "+10% for a second
   * residential unit", "50% of the loan amount on a jointly owned one".
   *
   * Carried here with NO editor behind it, deliberately and for one reason: a save is a
   * full-replacement PUT built from this form, so a field the form does not read is a field
   * the next save DELETES. The wizard therefore reads this and sends it back unchanged, which
   * keeps a seeded or API-authored adjustment alive through an edit of something else. The
   * scope (`income` vs `maxLoan`) is what makes an adjustment worth 300,000 on one applicant,
   * so losing one silently is not a cosmetic bug.
   */
  maxLoanAdjustments?: Array<{
    kind: 'upliftPercent' | 'sharePercent';
    percent: string;
    whenFactKey: string;
    whenOptionCode: string;
  }>;
}

/**
 * How a rate is charged. `reducing` charges interest on what is still owed; `flat` charges
 * it on the original amount for the whole tenor, which buys the customer 22-29% less loan
 * from the same instalment. Absent reads as `reducing` on the server, which is what every
 * program configured before the field existed was priced by.
 */
export type RateBasis = 'reducing' | 'flat';

export interface PricingConfig {
  isVariableRate: boolean;
  /** Interest-free years, on the car pricing card's axes (v37.0.0). */
  interestFreeYearsByFact?: FactGridConfig;
  rateBasis?: RateBasis;
  baseRatePercent?: string;
  currentEffectiveRatePercent?: string;
  variableRateNote?: string;
  spreadMinPercent?: string;
  spreadMaxPercent?: string;
  rateByEmploymentType?: RateBandMap;
  rateBySeniority?: RateBandMap;
  rateByTransferType?: RateBandMap;
  rateByTenor?: RateBandMap;
  /**
   * The N-axis rate grid, mirroring the backend's `pricing.rateByFact`.
   *
   * Typed against the editor's own mirror rather than left `unknown`: the wizard AUTHORS one
   * now (`app-fact-grid-editor`), so the shape has a single admin-side declaration and a
   * mis-shaped payload is a compile error rather than a 422 from the server.
   */
  rateByFact?: FactGridConfig;
  rateByDownPaymentPercent?: RateBandMap;
  rateByAssetValueBand?: RateBandMap;
  rateByLoanAmountBand?: RateBandMap;
  feeWaiverEnabledAtRatePercent?: string;
  feeWaiverMinTenorMonths?: number;
  feeWaiverPenaltyRatePercent?: string;
  feeWaiverPenaltyMinTenorMonths?: number;
  insuranceWaiverPenaltyRatePercent?: string;
  insuranceWaiverPenaltyMinTenorMonths?: number;
}

export interface EligibilityConfig {
  acceptedEmploymentTypes: string[];
  ageMin: number;
  ageMax: number;
  ageMinSelfEmployed?: number;
  ageMaxSelfEmployed?: number;
  minMonthlyIncomeEGP: string;
  minMonthlyIncomeSelfEmployedEGP?: string;
  minMonthsInJob: number;
  dbrCapPercent: string;
  /**
   * Feature 010 (FR-016) — optional income-band table that overrides the flat
   * cap. Ordered, inclusive upper bounds, final band open-ended (`null`).
   */
  dbrBands?: DbrBand[];
  /**
   * A cap per underwriting bucket — `{ salaried: '50', self_employed: '40' }`.
   *
   * Beats the income bands when set: a bank stating both means "40% for the self-employed,
   * whatever they earn". Keys are the COARSE buckets the engine folds a detailed employment
   * answer into, never the questionnaire's own vocabulary.
   */
  dbrCapPercentByEmploymentType?: Record<string, string>;
  /**
   * v37.10.0 — THIS loan's own instalment as a share of income, beside the debt-burden cap
   * that counts every instalment ("installment ≤ 40% of income, all installments ≤ 50%").
   * Absent = no such limit. Stated on the mortgage programs.
   */
  installmentCapPercent?: string | null;
  skipDbrCheck: boolean;
  acceptedTransferTypes: string[];
  requiresCD: boolean;
  requiresAutoLoanAtABK: boolean;
  requiresAutoLoanAtOtherBank: boolean;
  requiresCreditCardAtOtherBank: boolean;
  requiresCompoundProperty: boolean;
  requiresCollateral: boolean;
  requiresClubMembership: boolean;
  requiresExistingLoan: boolean;
  requiresFRMUVerification: boolean;
  requiresQualitativeReview: boolean;
  requiresNoDocuments: boolean;
  minimumCreditCardHoldingMonths?: number;
  competitorCardMustBeUnsecured?: boolean;
  clubClass?: string;
  compoundClass?: string;
  companyType?: string[];
  commercialBankIncomePercent?: string;
  publicBankIncomePercent?: string;
  minBankStatementBalanceEGP?: string;
  minAssetsValueEGP?: string;
}

export interface PerformanceCriteriaConfig {
  requiredMOBMonths: number;
  iScoreMOBPerformanceCheck: boolean;
  bkt1NoHitWithinMonths?: number;
  bkt2NoHitWithinMonths?: number;
  requireCurrentLoanStatus: boolean;
}

export const INCOME_ASSUMPTION_STRATEGIES = [
  'declared',
  'byYearsInJob',
  'byYearsInPractice',
  'byProfessorRank',
  'byMilitaryGrade',
  'byCDValue',
  'byTotalDeposits',
  'byCarInstallment',
  'byCarLoanAmount',
  'byCreditCardLimit',
  'byBankStatementPercent',
] as const;

export type BuiltinIncomeStrategy = (typeof INCOME_ASSUMPTION_STRATEGIES)[number];

/**
 * The prefix that makes a strategy name a REGISTRY FACT rather than a built-in method.
 * Mirrors the backend `FACT_STRATEGY_PREFIX` (`matching/types.ts`).
 */
export const FACT_STRATEGY_PREFIX = 'fact:';

export type IncomeAssumptionStrategy =
  | BuiltinIncomeStrategy
  | `${typeof FACT_STRATEGY_PREFIX}${string}`
  // A step pipeline. Not a twelfth METHOD — it is the shape a whole product is expressed in
  // (see `PRODUCT_RULE_STRATEGY`), and it earns a token so no reader mistakes it for one.
  | 'steps';

/** The `fact:<key>` token for a registry fact key. */
export function factStrategy(factKey: string): IncomeAssumptionStrategy {
  return `${FACT_STRATEGY_PREFIX}${factKey}`;
}

/** The fact key a strategy names, or `null` for a built-in method. */
export function factKeyOf(strategy: string): string | null {
  if (!strategy.startsWith(FACT_STRATEGY_PREFIX)) return null;
  const key = strategy.slice(FACT_STRATEGY_PREFIX.length);
  return key.length > 0 ? key : null;
}

/**
 * One operator-defined FACT, as the form needs it — the registry row plus enough of its
 * bound question to render the right editor and offer the right keys.
 *
 * Reduced from `EnumerationMember` by `registryFacts()` below rather than passed around
 * whole, so a component cannot start reading some other part of the member and quietly
 * grow a second idea of what a fact is.
 */
export interface RegistryFact {
  key: string;
  label: string;
  /**
   * The surrogate product that authored this fact, or `null` for one the platform shipped or
   * an operator made on the values rail. Provenance, never a constraint — any product's rule
   * may read any fact, and the picker offers all of them.
   */
  ownedBy: string | null;
  /** Absent when the fact points at no question — it cannot be offered as a method. */
  question: {
    code: string;
    label: string;
    type: AskQuestionType;
    active: boolean;
    options: Array<{ code: string; labelAr: string; labelEn: string }>;
    /**
     * The list those options are filed under — what a `factParentTable` step is keyed by.
     * Empty when they are filed under nothing, which is a parent table with no key list.
     */
    parentOptions: Array<{ code: string; labelAr: string; labelEn: string }>;
    /**
     * The operator-managed LIST these options came from, and the list those are filed
     * under. Derived server-side by coverage, never stored.
     *
     * `undefined` means the question is not backed by a registry list — a yes/no, a
     * numeric, or a hand-authored option set. That is a real answer, not a gap: a screen
     * offering lists to curate must show nothing rather than an empty one.
     */
    optionsEnumerationType?: string;
    parentEnumerationType?: string;
    /**
     * The answer this question is asked behind, or `null` when it is asked of everyone.
     *
     * Carried so a screen can tell what KIND of fact this is without a hand-typed list of
     * keys: the questionnaire's own gate is the statement, and it moves when the
     * questionnaire moves.
     */
    enabledWhen?: {
      questionCode: string;
      /** `equals` / `not_equals` carry `optionCode`; `in` carries `optionCodes`. */
      operator?: 'equals' | 'not_equals' | 'in';
      optionCode?: string;
      optionCodes?: string[];
    } | null;
  } | null;
}

/**
 * The facts a program may actually be keyed by, from the loaded registry members.
 *
 * Unbound facts are dropped, matching the backend's own registry read: offering a method
 * whose fact reads no question would let an operator configure a whole table that
 * resolves to nothing for every applicant — the silent failure this feature closes.
 * A bound-but-INACTIVE question is kept, because the program form warns about it in
 * words the operator can act on; hiding it would make an existing rule's method vanish
 * from its own picker.
 */
export function registryFacts(
  members: readonly EnumerationMember[],
  isAr: boolean,
): RegistryFact[] {
  return members.flatMap((m) => {
    const q = m.boundQuestion;
    if (!q) return [];
    return [
      {
        key: m.key,
        label: isAr ? m.labelAr : m.labelEn,
        ownedBy: m.surrogateProductKey ?? null,
        question: {
          code: q.code,
          label: isAr ? q.labelAr : q.labelEn,
          type: q.type,
          active: q.active,
          options: q.options,
          parentOptions: q.parentOptions ?? [],
          // Spread conditionally: `undefined` and "absent" mean the same thing here, and
          // writing the key with an undefined value makes `in` checks lie.
          ...(q.optionsEnumerationType !== undefined
            ? { optionsEnumerationType: q.optionsEnumerationType }
            : {}),
          ...(q.parentEnumerationType !== undefined
            ? { parentEnumerationType: q.parentEnumerationType }
            : {}),
          // Spread conditionally for the same reason as the two above: `undefined` here
          // means "an older backend did not send it", which is not the same claim as
          // `null` ("asked unconditionally"), and an `in` check must be able to tell them
          // apart.
          ...(q.enabledWhen !== undefined ? { enabledWhen: q.enabledWhen } : {}),
        },
      },
    ];
  });
}

/** One method as the picker and the review read-back render it. */
export interface IncomeMethodOption {
  value: IncomeAssumptionStrategy;
  label: string;
}

export interface IncomeMethodGroup {
  label: string;
  options: IncomeMethodOption[];
}

function methodLabel(strategy: BuiltinIncomeStrategy): string {
  switch (strategy) {
    case 'declared':
      return $localize`:@@bank_programs.strategy.declared:Declared (applicant-provided)`;
    case 'byYearsInJob':
      return $localize`:@@bank_programs.strategy.years_job:By years in job`;
    case 'byYearsInPractice':
      return $localize`:@@bank_programs.strategy.years_practice:By years in practice`;
    case 'byProfessorRank':
      return $localize`:@@bank_programs.strategy.professor_rank:By academic rank`;
    case 'byMilitaryGrade':
      return $localize`:@@bank_programs.strategy.military_grade:By military grade`;
    case 'byCDValue':
      return $localize`:@@bank_programs.strategy.cd_value:By certificate value`;
    case 'byTotalDeposits':
      return $localize`:@@bank_programs.strategy.total_deposits:By total deposits`;
    case 'byCarInstallment':
      return $localize`:@@bank_programs.strategy.car_installment:By car installment`;
    case 'byCarLoanAmount':
      return $localize`:@@bank_programs.strategy.car_loan_amount:By car loan amount`;
    case 'byCreditCardLimit':
      return $localize`:@@bank_programs.strategy.credit_card_limit:By credit card limit`;
    case 'byBankStatementPercent':
      return $localize`:@@bank_programs.strategy.bank_statement:By bank statement percent`;
  }
}

/**
 * The label for one method — the same words the picker shows, for the review read-back
 * and the read-only detail page.
 *
 * `facts` is optional so a caller that has not loaded the registry still renders
 * something honest for a `fact:` rule: the key, not a blank and not a guess. A program
 * whose fact was retired reads the same way, which is correct — the key is all that is
 * left of it.
 */
export function incomeMethodLabel(
  strategy: IncomeAssumptionStrategy,
  facts: readonly RegistryFact[] = [],
): string {
  // A step pipeline is not one of the eleven methods, and `methodLabel`'s switch has no case
  // for it — so this function returned `undefined` for every collateral program. Three call
  // sites patched around that individually and a fourth did not: `catalogProof()` on the
  // wizard treated the empty label as "this name states no income proof", which put the
  // whole income step behind a "nobody has said what this name reads" notice and left the
  // product-rule editor unreachable for all seven collateral programs. Answered once, here.
  if (strategy === PRODUCT_RULE_STRATEGY) {
    return $localize`:@@bank_programs.strategy.steps:Worked out step by step from what the customer owns`;
  }
  const factKey = factKeyOf(strategy);
  if (factKey !== null) {
    const fact = facts.find((f) => f.key === factKey);
    return fact
      ? $localize`:@@bank_programs.strategy.fact:By ${fact.label}:fact:`
      : $localize`:@@bank_programs.strategy.fact_unknown:By “${factKey}:fact:” (not in the registry)`;
  }
  return methodLabel(strategy as BuiltinIncomeStrategy);
}

/**
 * The eleven methods, grouped by what they actually READ.
 *
 * Eleven flat options was the weakest control in the wizard: nothing on screen separated
 * the four that read an answer the customer gave — the only ones whose fact can be missing,
 * and the only ones the binding line can check — from the six that read a figure off a
 * document, or from `declared`, which reads nothing and is not really a rule at all.
 *
 * Built here rather than typed into the template so this list and the review read-back
 * cannot disagree about a method's name.
 */
export function incomeMethodGroups(facts: readonly RegistryFact[] = []): IncomeMethodGroup[] {
  const opts = (values: readonly BuiltinIncomeStrategy[]): IncomeMethodOption[] =>
    values.map((value) => ({ value, label: methodLabel(value) }));
  // The four built-in fact methods and the registry facts sit in ONE group, because to
  // the operator they are the same kind of thing: a table keyed by something the
  // customer answered. The four keep their own tokens only because live offers froze
  // them (Principle I) — that is a storage detail, and surfacing it as two groups would
  // ask the operator to care about it.
  const askedOptions: IncomeMethodOption[] = [
    ...opts(['byMilitaryGrade', 'byProfessorRank', 'byYearsInPractice', 'byCreditCardLimit']),
    ...facts
      // The four seeded facts ARE registry rows now, so without this they would appear
      // twice — once under their frozen token, once under `fact:`. The built-in wins:
      // it is what existing programs carry, and two ways to say one thing is how two
      // programs end up meaning the same rule by different names.
      .filter((f) => !BUILTIN_FACT_KEYS.has(f.key))
      .map((f) => ({
        value: factStrategy(f.key),
        label: $localize`:@@bank_programs.strategy.fact:By ${f.label}:fact:`,
      })),
  ];
  return [
    {
      label: $localize`:@@bank_programs.strategy.group.asked:Reads an answer the customer gives`,
      options: askedOptions,
    },
    {
      label: $localize`:@@bank_programs.strategy.group.documents:Reads a figure from documents`,
      options: opts([
        'byYearsInJob',
        'byCDValue',
        'byTotalDeposits',
        'byCarInstallment',
        'byCarLoanAmount',
        'byBankStatementPercent',
      ]),
    },
    {
      label: $localize`:@@bank_programs.strategy.group.none:No rule`,
      options: opts(['declared']),
    },
  ];
}

/**
 * The registry keys the four built-in fact methods already cover.
 *
 * Mirrors the seeded `surrogate_fact` rows in migration
 * `20260815130000_surrogate_fact_registry`. Their tokens stay `byMilitaryGrade` &c. on
 * stored programs, so the picker must not offer the same fact a second time as
 * `fact:military_grade`.
 *
 * FACT keys, not question codes — see `BUILTIN_FACT_QUESTION_CODES` in
 * `core/surrogate-facts.ts`, which is the same four in the other namespace. The one entry
 * that differs (`credit_card_limit` here, `credit_card_total_limit` there) is the pair as
 * seeded, not a typo in either.
 */
const BUILTIN_FACT_KEYS = new Set([
  'military_grade',
  'academic_rank',
  'years_in_practice',
  'credit_card_limit',
]);

/** Which editor a method needs. Drives the type-driven rendering in step 3. */
export type IncomeMethodShape = 'none' | 'keyTable' | 'bands' | 'scalar' | 'steps';

/**
 * The shape each method is configured with, mirroring the backend's own grouping.
 *
 * `byCDValue` / `byTotalDeposits` are `bands` here even though the backend accepts a
 * legacy scalar for them: the editor offers the band table (the shape an admin should
 * author now), and a legacy scalar arrives already normalized into `scalar`, which the
 * section still renders so an untouched legacy program is readable and its value is
 * never silently dropped.
 */
export const INCOME_METHOD_SHAPE: Readonly<Record<BuiltinIncomeStrategy, IncomeMethodShape>> = {
  declared: 'none',
  byProfessorRank: 'keyTable',
  byMilitaryGrade: 'keyTable',
  byYearsInJob: 'bands',
  byYearsInPractice: 'bands',
  byCDValue: 'bands',
  byTotalDeposits: 'bands',
  byCarInstallment: 'scalar',
  byCarLoanAmount: 'scalar',
  byCreditCardLimit: 'scalar',
  byBankStatementPercent: 'scalar',
};

/** The platform enumeration a key method draws its row keys from (FR-006). */
export const INCOME_KEY_REGISTRY: Readonly<
  Partial<Record<BuiltinIncomeStrategy, 'professor_rank' | 'military_grade'>>
> = {
  byProfessorRank: 'professor_rank',
  byMilitaryGrade: 'military_grade',
};

/** The unit a band table's edges are expressed in — label only, never arithmetic. */
export const INCOME_BAND_UNIT: Readonly<Partial<Record<BuiltinIncomeStrategy, 'years' | 'EGP'>>> = {
  byYearsInJob: 'years',
  byYearsInPractice: 'years',
  byCDValue: 'EGP',
  byTotalDeposits: 'EGP',
};

/**
 * Which editor a method needs — built-in or registry fact.
 *
 * For a fact the shape follows the QUESTION, exactly as the backend resolves it: a
 * one-answer question keys a table, a number question bands one. Nothing is stored
 * saying which, so the two sides cannot disagree.
 *
 * An unknown fact (retired from the registry, or not loaded yet) is `none`: the form
 * shows no editor rather than an empty table the operator would fill in for a method
 * the server is about to reject with `INCOME_RULE_FACT_UNAVAILABLE`.
 */
export function incomeMethodShape(
  strategy: IncomeAssumptionStrategy,
  facts: readonly RegistryFact[] = [],
): IncomeMethodShape {
  const factKey = factKeyOf(strategy);
  if (factKey !== null) {
    const question = facts.find((f) => f.key === factKey)?.question;
    if (!question) return 'none';
    // Only a NUMBER is banded. Every other answer is looked up by a KEY — one option code,
    // several (a multi-pick, read by the bank's own row order), or the reserved presence key
    // a text answer offers. Mirrors `resolveRegistryFact`, so the two sides cannot disagree.
    return question.type === 'NUMERIC' ? 'bands' : 'keyTable';
  }
  if (strategy === PRODUCT_RULE_STRATEGY) return 'steps';
  return INCOME_METHOD_SHAPE[strategy as BuiltinIncomeStrategy] ?? 'none';
}

// ---------------------------------------------------------------------------
// Product rules — a step pipeline (`strategy: 'steps'`)
// ---------------------------------------------------------------------------

/**
 * The token that says a rule is a step pipeline. Mirrors `PRODUCT_RULE_STRATEGY` in
 * `backend/src/matching/types.ts`.
 *
 * A collateral product — the compound-ownership guarantee, the club-membership loan — reads
 * several answers and derives a borrowing CEILING rather than an income, so it cannot be
 * said as one of the eleven methods. Its structure is the catalog name's and its figures are
 * the bank's, which is the same split the eleven already follow for `amounts`.
 */
export const PRODUCT_RULE_STRATEGY = 'steps';

/** The ops a step may run. Mirrors `STEP_OPS` on the backend. */
export const STEP_OPS = [
  'constant',
  'factNumber',
  'factChoiceTable',
  'factParentTable',
  'bandTable',
  'percentOf',
  'upliftPercent',
  'multiply',
  'divide',
  'sum',
  'subtract',
  'minOf',
  'maxOf',
  'coalesce',
  'pickByFact',
] as const;

export type StepOp = (typeof STEP_OPS)[number];

export type ValueRef = { step: string } | { fact: string } | { const: string };

export interface RuleStep {
  id: string;
  op: StepOp;
  fact?: string;
  of?: ValueRef | ValueRef[];
  /** `pickByFact`: which answer each entry of `of` belongs to, positionally. */
  branches?: string[];
  /**
   * `pickByFact`: whether `branches` name the ANSWER's own option codes (absent, the default)
   * or the CLASS each answer is filed under.
   *
   * Read here for one reason — a column heading. The branches of a class-keyed column are
   * keys of the list the answers are filed under, so the answer list cannot name them, and
   * the heading renders as a raw slug unless the class list is consulted instead.
   */
  branchOn?: 'answer' | 'parentClass';
  /** A product's own groups name their columns here (v36.1.0); screens only. */
  branchLabels?: Readonly<Record<string, { labelEn: string; labelAr: string }>>;
  /** A product's own groups name the rows of a `factParentTable` here (v37.0.0); screens only. */
  rowLabels?: Readonly<Record<string, { labelEn: string; labelAr: string }>>;
}

export interface ProductRuleOutput {
  kind: 'monthlyIncome' | 'maxAmount';
  from: string;
  baselineDbrPercent?: string;
}

export const GATE_REASON_CODES = [
  'DOWN_PAYMENT_BELOW_MIN',
  'UNIT_PRICE_BELOW_MIN',
  'CONTRACT_TOO_NEW',
  'CONTRACT_TOO_OLD',
  'OWNERSHIP_NOT_CONFIRMED',
  'MULTI_UNIT_NOT_CONFIRMED',
  'SELF_EMPLOYED_DOCS_MISSING',
  'BUSINESS_TOO_NEW',
  'LOAN_TOO_NEW',
  'GATE_NOT_MET',
] as const;

export type GateReasonCode = (typeof GATE_REASON_CODES)[number];

export type RuleGate =
  | {
      id: string;
      kind: 'number';
      op: 'gte' | 'lte' | 'gt' | 'lt' | 'between';
      left: ValueRef;
      right?: ValueRef;
      reasonCode: GateReasonCode;
    }
  | {
      id: string;
      kind: 'numberByKey';
      op: 'gte' | 'lte';
      left: ValueRef;
      keyedBy: string;
      reasonCode: GateReasonCode;
    }
  | {
      id: string;
      kind: 'choice';
      op: 'eq' | 'neq' | 'in';
      fact: string;
      expect: string[];
      reasonCode: GateReasonCode;
    };

/** One step's or gate's figures — the only half a bank program stores. */
export interface StepFigures {
  valueEGP?: string;
  keyTable?: IncomeKeyTableRow[];
  bands?: IncomeBand[];
  scalar?: { value: string; unit: 'percent' | 'multiplier' };

  // --- a step pipeline (`strategy: 'steps'`) ---
  //
  // STRUCTURE belongs to the catalog name and is merged onto every program under it on every
  // read; a bank program never stores it, and the API strips it if one is sent. FIGURES are
  // the bank's, and are the only half a program save carries.

  /** Catalog rules only. Present on a program response solely because the type is shared. */
  steps?: RuleStep[];
  gates?: RuleGate[];
  output?: ProductRuleOutput;
  /** The bank's figures, by step id and gate id. */
  stepParams?: Record<string, StepFigures>;
  minValue?: string;
  maxValue?: string;
  applies?: boolean;
}

/**
 * Which editor a step's figures are typed into.
 *
 * The point of this map is that a new OP costs no new UI as long as it reuses a shape the
 * three existing editors already draw — the same trade `INCOME_METHOD_SHAPE` makes for the
 * eleven methods. `'none'` covers the arithmetic ops, which have nothing for a bank to state.
 */
export const STEP_OP_SHAPE: Readonly<Record<StepOp, IncomeMethodShape>> = {
  constant: 'scalar',
  factNumber: 'none',
  factChoiceTable: 'keyTable',
  factParentTable: 'keyTable',
  bandTable: 'bands',
  percentOf: 'scalar',
  upliftPercent: 'scalar',
  multiply: 'scalar',
  divide: 'scalar',
  sum: 'none',
  subtract: 'none',
  minOf: 'none',
  maxOf: 'none',
  coalesce: 'none',
  // Two columns, and each is a step of its own with its own figures. Nothing to type here.
  pickByFact: 'none',
};

/** The refs a step operates on, normalised. */
export function stepRefs(step: RuleStep): ValueRef[] {
  if (step.of === undefined) return [];
  return Array.isArray(step.of) ? step.of : [step.of];
}

/**
 * A step whose factor comes from a SECOND input states no figure of its own.
 *
 * One bank's required down payment is the customer's percentage of the customer's price —
 * two answers and no bank number — so asking the operator for a percentage there would be
 * asking for one the engine then ignores.
 */
export function stepTakesFigures(step: RuleStep): boolean {
  const shape = STEP_OP_SHAPE[step.op];
  if (shape === 'none') return false;
  if (shape === 'scalar' && step.op !== 'constant' && stepRefs(step).length >= 2) return false;
  return true;
}

/**
 * Every fact key a rule reads — one walk, shared.
 *
 * The same derivation as the backend's `factsReadBy`, and it existed twice on this side (the
 * rule editor's chip row and the check panel's sample inputs) with the identical closure and
 * the identical comment saying it must not drift. A gate kind gaining a fact-bearing field
 * then had to be found in three places; missing one meant the editor listing a fact the quote
 * would refuse on, or a check panel offering a sample the rule never reads.
 */
export function factKeysReadBy(steps: readonly RuleStep[], gates: readonly RuleGate[]): string[] {
  const keys = new Set<string>();
  const addRefs = (of: RuleStep['of'] | undefined): void => {
    if (of === undefined) return;
    for (const ref of Array.isArray(of) ? of : [of]) if ('fact' in ref) keys.add(ref.fact);
  };
  for (const step of steps) {
    if (step.fact) keys.add(step.fact);
    addRefs(step.of);
  }
  for (const gate of gates) {
    if (gate.kind === 'choice') {
      keys.add(gate.fact);
      continue;
    }
    addRefs(gate.left);
    // The right-hand side too: a gate may compare one ANSWER against another, and a fact
    // reachable only from there is still a fact the rule reads.
    if (gate.kind === 'number') addRefs(gate.right);
    if (gate.kind === 'numberByKey') keys.add(gate.keyedBy);
  }
  return [...keys];
}

/**
 * The steps a `coalesce` chooses between, plus the steps a gate compares against — the
 * OPTIONAL ones, which a bank leaves blank to decline a derivation the catalog offers.
 *
 * Derived from the rule, never stored, exactly as on the backend: a stored "optional" flag
 * would be a second statement of the same fact, free to disagree with the list the coalesce
 * actually names.
 */
export function optionalStepIds(
  steps: readonly RuleStep[],
  gates: readonly RuleGate[],
): Set<string> {
  const ids = new Set<string>();
  for (const step of steps) {
    // `pickByFact` for the same reason as `coalesce`: a bank that sells only the standard
    // column leaves the other blank, and the step falls back to the one it configured.
    if (step.op !== 'coalesce' && step.op !== 'pickByFact') continue;
    for (const ref of stepRefs(step)) if ('step' in ref) ids.add(ref.step);
  }
  for (const gate of gates) {
    if (gate.kind === 'number' && gate.right !== undefined && 'step' in gate.right) {
      ids.add(gate.right.step);
    }
  }
  return ids;
}

/** Whether the bank has stated enough for this step to produce anything. */
export function stepIsConfigured(step: RuleStep, figures: StepFigures | undefined): boolean {
  if (!stepTakesFigures(step)) return true;
  const f = figures ?? {};
  switch (STEP_OP_SHAPE[step.op]) {
    case 'keyTable':
      return (f.keyTable?.length ?? 0) > 0;
    case 'bands':
      return (f.bands?.length ?? 0) > 0;
    case 'scalar':
      return step.op === 'constant'
        ? f.valueEGP !== undefined && f.valueEGP !== ''
        : f.scalar?.value !== undefined && f.scalar.value !== '';
    default:
      return true;
  }
}

/** Whether the bank turned this gate on. A gate with no figures does not apply. */
export function gateIsConfigured(
  gate: RuleGate,
  figures: StepFigures | undefined,
  configuredStepIds: ReadonlySet<string>,
): boolean {
  const f = figures ?? {};
  if (gate.kind === 'choice') return f.applies === true;
  if (gate.kind === 'numberByKey') return (f.keyTable?.length ?? 0) > 0;
  if (gate.right !== undefined) {
    return 'step' in gate.right ? configuredStepIds.has(gate.right.step) : true;
  }
  return (
    (f.minValue !== undefined && f.minValue !== '') ||
    (f.maxValue !== undefined && f.maxValue !== '')
  );
}

/**
 * The rows a fact's key table may carry — the bound question's own options.
 *
 * NOT an enumeration, unlike the two built-in key methods. That is the whole point of
 * binding a question: the keys the bank picks from and the answers the customer picks
 * from are ONE list, so a renamed option cannot leave a table pointing at a key nobody
 * can answer. Empty for a built-in method (its keys come from `INCOME_KEY_REGISTRY`)
 * and for a numeric fact.
 */
export function factKeyOptions(
  strategy: IncomeAssumptionStrategy,
  facts: readonly RegistryFact[] = [],
): Array<{ code: string; labelAr: string; labelEn: string }> {
  const factKey = factKeyOf(strategy);
  if (factKey === null) return [];
  const question = facts.find((f) => f.key === factKey)?.question;
  if (!question) return [];
  // A TEXT answer is read for PRESENCE only, so the one row a bank can state a figure
  // against is the reserved key. Offered as a row rather than left empty: an empty list
  // reads as "this fact cannot be configured", and it can — with exactly one figure.
  if (question.type === 'TEXT') return [PRESENCE_FACT_OPTION];
  // SINGLE_SELECT and MULTI_SELECT share one list: a multi-pick is keyed by the SAME option
  // codes, several at a time, and the bank's row order decides which pick is read.
  return question.type === 'NUMERIC' ? [] : question.options;
}

/**
 * The key a TEXT-bound fact's table is keyed by, and its label.
 *
 * Mirrors `PRESENCE_FACT_LOOKUP_KEY` in `backend/src/matching/pipeline/fact-value.ts`. A
 * literal here rather than a fetched value because it is a CONTRACT, not data: the engine
 * looks this key up and the label is the operator's words for it.
 */
export const PRESENCE_FACT_LOOKUP_KEY = 'answered';

/**
 * Both label fields carry the SAME localized string on purpose: every consumer picks one
 * of the two by the running locale, and this row is not a registry value with a label per
 * language — it is the platform's own words for "the question was answered".
 */
const PRESENCE_FACT_OPTION = {
  code: PRESENCE_FACT_LOOKUP_KEY,
  get labelAr(): string {
    return presenceLabel();
  },
  get labelEn(): string {
    return presenceLabel();
  },
};

function presenceLabel(): string {
  return $localize`:@@income_rule.fact.presence_key:They answered the question`;
}

/** One row of a key table: a registry member and the income the bank assigns it. */
export interface IncomeKeyTableRow {
  key: string;
  /** Decimal string, > 0. */
  incomeEGP: string;
}

/**
 * One income band, half-open `[fromInclusive, toExclusive)`; `toExclusive: null`
 * is the open-ended last band.
 *
 * Unlike the numeric SCORE bands, the FIRST edge is real and editable: a bank's
 * value table may legitimately start above zero, and below that floor the rule
 * yields a stated reason rather than a zero.
 */
export interface IncomeBand {
  fromInclusive: string;
  toExclusive: string | null;
  incomeEGP: string;
}

/**
 * The CANONICAL income rule (FR-014). The backend normalizes on read, so the form
 * never sees a legacy blob — the legacy fields below are kept only so a
 * read-modify-write cycle on an un-migrated program cannot lose them.
 */
/**
 * A catalog program name's income rule, and who is reading it.
 *
 * `programs` is what lets the screen say "6 programs · 4 take these amounts · 2 set
 * their own" — and it is the same list the `INCOME_PROOF_IN_USE` refusal names, so the
 * operator sees who blocks a proof change before they attempt it rather than after.
 */
/**
 * One surrogate bank program filed under a catalog name.
 *
 * Declared once and used by both carriers, because they are the same list read from two
 * directions — a name's own programmes, and every programme reachable through a product.
 *
 * The NAMES matter as much as the code. A product is routinely sold as several programmes off
 * one mechanism — four banks price the compound guarantee off one frame — so a list of bare
 * codes cannot say which is which. The two ABK doctor programmes were the sharpest case and
 * are no longer one: they differ by half at every band and in rate, tenor, age, maximum and
 * cap, which is why each now has its own product and its own catalog name.
 */
/**
 * A loan duration in months. Both ends or neither — a floor from one place and a ceiling from
 * another is a range nobody stated.
 */
export interface TenorDefaults {
  minMonths: number;
  maxMonths: number;
}

/**
 * The debt-burden caps a NEW bank program under a surrogate product starts from — the bank
 * program's own `eligibility` field names. COPIED into the form on a create only; the engine
 * never reads them. Percentages as decimal strings.
 */
export interface DbrDefaults {
  dbrCapPercent?: string;
  dbrCapPercentByEmploymentType?: Record<string, string>;
}

/**
 * The loan SIZE a program under this product falls back to when it states none.
 *
 * The sibling of `TenorDefaults`: both amounts or neither, inherited live rather than copied
 * at create. DECIMAL STRINGS, never numbers — this is money (Principle I).
 */
export interface LoanAmountDefaults {
  minAmountEGP: string;
  maxAmountEGP: string;
}

/**
 * The INTEREST RATE a program under this product falls back to when it states none.
 *
 * ONE STATEMENT, not three fields: the rate, the basis it is charged on and the
 * variable-rate disclosure travel together, because a percentage on its own does not say
 * what the customer pays — the same rate over the same tenor buys 22–29% more loan on a
 * declining balance than flat — and `isVariableRate` decides WHICH figure is the price.
 *
 * DECIMAL STRINGS, never numbers (Principle I). Inherited live, like the duration and the
 * size beside it, and since the bank-program wizard stopped asking for a rate it is where
 * most programmes are priced from.
 */
export interface RateDefaults {
  isVariableRate: boolean;
  /** The price when `isVariableRate` is false. */
  baseRatePercent?: string;
  /** The price when `isVariableRate` is true. */
  currentEffectiveRatePercent?: string;
  /** What the reset is tied to. Only meaningful on a variable rate. */
  variableRateNote?: string;
  /** `reducing` (declining balance) or `flat`. Absent reads as `reducing`. */
  rateBasis?: RateBasis;
}

export interface ProgramUnderName {
  programCode: string;
  friendlyName: string;
  /** Nullable on the column — fall back to `friendlyName`, never render an empty line. */
  friendlyNameAr: string | null;
  /** `null` when the programme is filed under no bank. */
  bankNameEn: string | null;
  bankNameAr: string | null;
  /** `false` when it takes the catalog's figures instead of typing its own. */
  ownAmounts: boolean;
  /**
   * `false` when it states no loan duration of its own and reads the product's.
   *
   * A separate axis from `ownAmounts`: a bank that types its own income tables has said
   * nothing about how long it lends for, and both directions occur.
   */
  ownTenor: boolean;
  /** `false` when it states no I-Score tiers of its own and reads the product's. */
  ownIScoreTiers: boolean;
  /**
   * `false` when it states no loan SIZE of its own and reads the product's — a third axis
   * again, independent of both above it.
   */
  ownLoanAmounts: boolean;
  /**
   * `false` when it states no INTEREST RATE of its own and is priced at the product's — a
   * fifth axis, and the one most programmes created from now on are on, since the wizard no
   * longer asks for a rate.
   */
  ownRate: boolean;
  /**
   * True when this program reads the product's PLAN tables rather than its own.
   *
   * The INVERSE of `ownTenor` above, deliberately: a duration is inherited by stating
   * nothing, and plans are inherited by saying so.
   */
  followsPlans: boolean;
}

/**
 * The PLAN tables a surrogate product hands the programs that opted in.
 *
 * Six independently optional grids, all keyed by the share the applicant puts down: the
 * rate, the two ends of the term, the financed share, the floor and the cover the bank
 * demands on the car. One plan is a row across them — "20% down, 10%, 6-60 months, we
 * finance 80%, not under a million, insure it at 1% a year".
 */
/** v37.1.0 — what a car program finances. */
export type CarCondition = 'new' | 'used' | 'any';

export interface PlanDefaults {
  rateByFact?: FactGridConfig;
  minMonthsByFact?: FactGridConfig;
  maxMonthsByFact?: FactGridConfig;
  ltvCeilingByFact?: FactGridConfig;
  minAmountByFact?: FactGridConfig;
  carInsuranceRateByFact?: FactGridConfig;
  /** A bank program's own only (2026-11-20): the oldest the car may be when the loan ends. */
  maxCarAgeAtEndYearsByFact?: FactGridConfig;
  /** Interest-free years by deposit (v37.0.0). */
  interestFreeYearsByFact?: FactGridConfig;
  /** The oldest the car may be today, years (v37.0.0). */
  maxVehicleAgeYearsByFact?: FactGridConfig;
}

/**
 * Whose plan tables a program reads. ABSENT READS AS `'own'` — every program written before
 * the field existed carries its own figures, so absence must change nothing.
 */
export type PlansSource = 'product' | 'own';

/**
 * v37.8.0 — whose debt-burden caps a bank program holds: `'catalog'` mirrors the program
 * catalog's (the product's when the name sells one, the name's own otherwise) and is rewritten
 * on every catalog save; `'own'` is this bank's override.
 */
export type DbrSource = 'catalog' | 'own';

export interface ProgramNameIncomeRule {
  programNameKey: string;
  labelAr: string;
  labelEn: string;
  /** `null` = nobody has decided. A surrogate program cannot be filed under it yet. */
  incomeRule: IncomeAssumptionConfig | null;
  valueSources: ValueSourceMap;
  programs: ProgramUnderName[];
  /** v37.8.0 — the name's own DBR caps; the catalog's only while it sells no product. */
  dbrDefaults?: DbrDefaults | null;
  /**
   * v37.8.0 — the program catalog's DBR caps for this name, as a bank program mirrors them
   * (the product's when the name sells one). `null` = no flat cap stated; nothing can follow.
   */
  catalogDbr?: DbrDefaults | null;
  /** v37.8.0 — every bank program under the name, by whose caps it holds. */
  dbrPrograms?: { following: string[]; own: string[] };
  /**
   * The surrogate product this name takes its calculation from, or `null` when it states
   * its own rule.
   *
   * Carries the RULE, not just the key, and that is what the screen needs: `incomeRule`
   * above is NULL for a linked name, so without this the catalog page would have nothing
   * to render for the product it is selling. Shown read-only, with a link to the product.
   */
  surrogateProduct: {
    key: string;
    labelAr: string;
    labelEn: string;
    active: boolean;
    incomeRule: IncomeAssumptionConfig | null;
    /**
     * The maximum-loan grid this product declares — the axes and the row and column keys, in
     * the order its sheet prints them. `null` when it declares none, which is when the bank
     * builds its own table row by row exactly as before.
     *
     * SHAPE ONLY, no money. Resolved on the server off the blueprint registry rather than
     * stored, so there is one authority for what a row means.
     */
    cap: ProductCapShape | null;
    /**
     * The amounts an operator set once on the product, which a new bank program starts from.
     *
     * COPIED on arrival, never inherited: the bank stores its own rows, and changing these
     * later moves no program that has already saved. `null` = the product states none, which
     * is the state every product ships in.
     */
    capDefaults: MaxLoanByFactRow[] | null;
    /** The DBR caps a new program starts from, copied on a create like the amounts above. */
    dbrDefaults: DbrDefaults | null;
    /**
     * The loan duration a program under this name falls back to when it states none.
     *
     * INHERITED, unlike `capDefaults` directly above — which is why the two are drawn
     * differently: a blank cap grid on a new program is a set of boxes to fill, a blank
     * duration is a live statement that this bank lends over the product's months.
     */
    tenorDefaults: TenorDefaults | null;
    /**
     * The loan SIZE a program under this name falls back to when it states none, on exactly
     * the terms the duration above is inherited: live, not copied at create.
     */
    loanAmountDefaults: LoanAmountDefaults | null;
    /**
     * The RATE a program under this name is quoted at when it states none of its own.
     *
     * The wizard reads it to say what the programme is priced at in place of the rate card
     * it no longer has.
     */
    rateDefaults: RateDefaults | null;
    /** The product's default PLAN tables, or `null` when it states none. */
    planDefaults: PlanDefaults | null;
    /** The product's default I-Score tiers, or `null` when it states none. */
    iScoreDefaults: IScoreTiers | null;
  } | null;
}

/** One surrogate product in the library list. */
export interface SurrogateProductSummary {
  key: string;
  labelAr: string;
  labelEn: string;
  active: boolean;
  /** v36.5.0 — the loan type it is for; `null` = not said yet. */
  loanCategory?: LoanCategory | null;
  /** ISO timestamps — on the list only (the catalog card shows them). */
  createdAt?: string;
  updatedAt?: string;
  /** The proof it reads. `null` = it states no calculation yet. */
  strategy: string | null;
  /** What the calculation arrives at: an assumed income, or a borrowing ceiling. */
  outputKind: 'monthlyIncome' | 'maxAmount' | null;
  /** How many ways of reaching that figure it offers. `null` = built by hand, so no form. */
  wayCount: number | null;
  /**
   * The facts those ways read, in way order — what tells two products of the SAME shape
   * apart. Two auto products each worked out one way by dividing a number the customer
   * states printed the identical sentence without it, and read as one product entered twice.
   *
   * Optional on the wire so this bundle still runs against a backend that predates it, and
   * absent reads as "not known" rather than as "reads nothing" — the same posture
   * `capPrograms` takes below, and for the same reason: a card must not invent a claim from
   * a field nobody sent. Can be SHORTER than `wayCount` (a flat-amount way states no fact),
   * which is why the card names one only when both are exactly one.
   */
  readsFactKeys?: string[];
  /** Catalog names taking their calculation from it. Empty = nothing sells it yet. */
  usedBy: string[];
  /**
   * Programs capping their maximum by an answer this product asks for.
   *
   * The only measure of usage that finds a CAP-ONLY product: it works out no income, so no
   * catalog name may link to it and `usedBy` is empty however many banks quote a cap from it.
   *
   * Optional on the wire so this bundle still runs against a backend that predates it, and
   * absent reads as "none known" rather than as zero — the same posture `hasOwnIncomeRule`
   * takes, and for the same reason: a card must not invent a claim from a field nobody sent.
   */
  capPrograms?: string[];
  /**
   * Works out no income, so no catalog name may sell it — a bank caps its own program by the
   * answer instead. Optional on the wire, absent reads as `false`.
   */
  capOnly?: boolean;
  /**
   * What stops it going live, `[]` when nothing does (v33.0.0). An OFF product with reasons
   * is a DRAFT. Optional on the wire; absent reads as ready.
   */
  notReady?: SurrogateProductNotReadyReason[];
  /** How many answers it reads. */
  askCount?: number;
}

export type SurrogateProductNotReadyReason = 'no_calculation' | 'asks_nothing';

// ---------------------------------------------------------------------------
// Product lifecycle (v33.0.0)
// ---------------------------------------------------------------------------

export type ProductStartFrom = 'blank' | 'starter' | 'copy' | 'cap';

export interface CreateSurrogateProductRequest {
  labelEn: string;
  labelAr: string;
  startFrom: ProductStartFrom;
  /** v36.5.0 — the loan type it is for. A label, never a restriction. */
  loanCategory?: LoanCategory;
  blueprintKey?: string;
  sourceKey?: string;
}

export interface SurrogateProductDeleted {
  key: string;
  deletedFacts: string[];
  keptFacts: string[];
}

export interface SurrogateProductCheckInput {
  factKey: string;
  questionCode: string | null;
  labelEn: string;
  labelAr: string;
  type: 'choice' | 'number';
  options: { code: string; labelEn: string; labelAr: string }[];
}

export interface SurrogateProductCheckInputs {
  key: string;
  outputKind: 'monthlyIncome' | 'maxAmount' | null;
  ways: string[];
  inputs: SurrogateProductCheckInput[];
}

export interface SurrogateProductCheckAnswer {
  factKey: string;
  optionCode?: string;
  value?: string;
}

export type SurrogateProductCheckResult =
  | { ok: true; kind: 'monthlyIncome' | 'maxAmount'; valueEGP: string }
  | { ok: false; reason: string; factKey?: string; gateId?: string; gateReasonCode?: string };

// ---------------------------------------------------------------------------
// The friendly form
// ---------------------------------------------------------------------------
//
// Mirrors `backend/src/matching/pipeline/product-template.ts`. It is a MIRROR and not a
// second authority: the compile happens on the server, the screen sends these answers and
// renders the rule that comes back. Nothing here decides what a shape compiles to, so the
// two cannot disagree about it.

/** How the figure is worked out — the one question every product answers. */
export type TemplateMechanismKind =
  | 'choiceTable'
  | 'classTable'
  | 'numberBand'
  | 'shareOf'
  | 'multipleOf'
  | 'dividedBy'
  | 'flatAmount';

/** A second column — on the whole product (`secondColumn`) or on one way (`column`). */
export interface TemplateColumn {
  fact: string;
  branches: string[];
  branchOn?: 'answer' | 'parentClass';
  /** The product's own groups, one per branch in branch order (v36.1.0). */
  groups?: TemplateGroup[];
  /** The Manage values list its answers are read from (v37.0.0). */
  listType?: string;
  /** Answers read through another list (v37.0.0): answer code → list value code. */
  valueMap?: Record<string, string>;
  /** Per group of list values: value code → group key. */
  valueGroups?: Record<string, string>;
  mappedAs?: 'value' | 'group';
}

/** One of a product's own groups. `key` never changes on a rename: figures hang off it. */
/**
 * A ready method (v37.0.0): one way of working out a product's amount, picked on the product
 * page and COPIED into it. `figures` is keyed by column: `''` = the first, else a branch key.
 */
export interface MethodTemplate {
  key: string;
  labelEn: string;
  labelAr: string;
  mechanism: TemplateMechanism;
  figures: Record<string, StepFigures>;
  /** Its own groups' members, per question. */
  placements: Record<string, Array<{ valueId: string; code: string; group: string }>>;
  /** `seed` = shipped with the platform, `operator` = added on the dashboard. */
  source: string;
  sortOrder: number;
  updatedAt: string;
  /** Products with a method linked to it: a save changes them, and a delete is refused. */
  usedBy: Array<{ key: string; labelEn: string; labelAr: string }>;
}

/** A question a surrogate method may be built on (v37.0.0). */
export interface MethodQuestion {
  code: string;
  labelAr: string;
  labelEn: string;
  type: string;
  /** The Manage values list whose values are its answers, or null. */
  listType: string | null;
  /** Every list whose values cover all of its answers. */
  listTypes: string[];
  /** The fact bound to it, or null when picking it binds one. */
  factKey: string | null;
}

/** A save, and what it did to the products linked to the method. */
export interface MethodTemplateSaved extends MethodTemplate {
  propagation: {
    updated: string[];
    refused: Array<{ key: string; code: string; meta?: Record<string, unknown> }>;
  };
}

export interface MethodTemplateWrite {
  labelEn: string;
  labelAr: string;
  mechanism: TemplateMechanism;
  figures: Record<string, StepFigures>;
  placements?: Record<string, Array<{ valueId: string; code: string; group: string }>>;
}

export interface TemplateGroup {
  key: string;
  labelEn: string;
  labelAr: string;
}

type MechanismShape =
  | { kind: 'choiceTable'; fact: string }
  /** `groups`: the product's own groups, one row each (v37.0.0). */
  | { kind: 'classTable'; fact: string; groups?: TemplateGroup[] }
  | { kind: 'numberBand'; fact: string }
  | { kind: 'shareOf'; fact: string }
  | { kind: 'multipleOf'; fact: string }
  | { kind: 'dividedBy'; fact: string }
  | { kind: 'flatAmount' };

/**
 * One way, optionally split into columns of its own. `column` is carried by the form and
 * never authored there yet — see `product-template.page.ts` `wayGroup`.
 */
export type TemplateMechanism = MechanismShape & {
  column?: TemplateColumn;
  /** The ready method this way is linked to (v37.0.0); saving that method rewrites the way. */
  methodKey?: string;
  /** The Manage values list its answers are read from (v37.0.0); absent = the one that matches. */
  listType?: string;
  /** Answers read through another list (v37.0.0): answer code → list value code. */
  valueMap?: Record<string, string>;
  /** Per group of list values: value code → group key. */
  valueGroups?: Record<string, string>;
  mappedAs?: 'value' | 'group';
};

export type ConditionMeasure = { of: 'fact'; fact: string } | { of: 'answer' };

export type ConditionTest =
  | { op: 'atLeast' }
  | { op: 'atMost' }
  | { op: 'between' }
  | { op: 'oneOf'; expect: string[] }
  | { op: 'atLeastShareOf'; fact: string }
  | { op: 'atLeastPerAnswer'; keyedBy: string }
  | { op: 'atMostPerAnswer'; keyedBy: string };

export interface TemplateCondition {
  id: string;
  measure: ConditionMeasure;
  test: ConditionTest;
  reasonCode: GateReasonCode;
}

export interface ProductTemplate {
  version: 1;
  /**
   * The predefined product this form was started from, when it was.
   *
   * Provenance for the SCREEN — it is what lets the form reopen with this product's own rows,
   * worked examples and mechanism sentence instead of the generic three questions. The
   * compiler ignores it, so a product that predates the library reads exactly as it always
   * did.
   */
  blueprintKey?: string;
  outputKind: 'monthlyIncome' | 'maxAmount';
  baselineDbrPercent?: string;
  primary: TemplateMechanism;
  /** Superseded by `alternatives`; still read, so a row saved before it keeps working. */
  alternative?: TemplateMechanism;
  /** Every other way to reach the figure. Each bank fills in the ones it sells. */
  alternatives?: TemplateMechanism[];
  combine?: 'lower' | 'higher';
  /** Two ways or more: alternatives (one is read) or summed. Absent reads as `exclusive`. */
  waysAre?: 'exclusive' | 'combined';
  secondColumn?: TemplateColumn;
  uplift?: {
    fact: string;
    whenOption: string;
    otherwiseOption: string;
    /** What it lifts. `'income'` when unstated, which is what every stored form meant. */
    scope?: 'income' | 'maxLoan';
  };
  /**
   * The portion of the figure this applicant is lent against.
   *
   * Two shapes. `choice` is the bank's percentage switched on by one answer — the joint
   * ownership halving two sheets print. `statedPercent` is a percentage the APPLICANT states
   * as a number, and the figure is scaled by it; it carries no bank figure, so the editor
   * renders no box for it (`stepTakesFigures` — a scalar op with a second input).
   *
   * An absent `kind` reads as `'choice'`, which is what every form saved before the union
   * existed meant.
   */
  share?:
    | {
        kind?: 'choice';
        fact: string;
        whenOption: string;
        otherwiseOption: string;
        scope?: 'income' | 'maxLoan';
      }
    | { kind: 'statedPercent'; fact: string; scope?: 'income' | 'maxLoan' };
  iScore?: boolean;
  conditions: TemplateCondition[];
}

/** Which of the three shelves of the library a product sits on. */
export type BlueprintGroup = 'income' | 'ceiling' | 'cap';

/** One thing a predefined product asks, and whether the platform can already ask it. */
export interface ProductBlueprintAsk {
  factKey: string;
  kind: 'choice' | 'number' | 'bindQuestion' | 'platformFact' | 'derivedFact';
  questionCode?: string;
  listTypeKey?: string;
  factExists: boolean;
  questionExists: boolean;
  listExists: boolean;
}

/** One predefined product. Structure and existence — the words are this bundle's. */
export interface ProductBlueprint {
  key: string;
  group: BlueprintGroup;
  /** The DEFAULT product name, which the operator may overwrite before saving. */
  labelEn: string;
  labelAr: string;
  outputKind: ProductTemplate['outputKind'] | null;
  wayCount: number;
  hasSecondColumn: boolean;
  conditionCount: number;
  hasCap: boolean;
  /** A question only a bank can answer, which changes every figure the product quotes. */
  openQuestion?: string;
  asks: ProductBlueprintAsk[];
  creates: { lists: number; values: number; questions: number; facts: number };
  /** The brackets a published sheet prints, offered to the figures form. Edges, never amounts. */
  suggestedBands: Array<{
    wayIndex: number;
    /** The step id those brackets belong in, resolved by the server, which owns slot naming. */
    slotId: string;
    edges: Array<{ fromInclusive: string; toExclusive: string | null }>;
  }>;
}

/** What the form screen reads on open. */
export interface SurrogateProductTemplateResponse {
  key: string;
  labelAr: string;
  labelEn: string;
  template: ProductTemplate | null;
  /** What the stored form compiles to right now — rendered, never re-posted. */
  compiled: IncomeAssumptionConfig | null;
  /** True when the calculation was authored by hand, so there is no form to open. */
  advanced: boolean;
}

/** The bureau-score fact. One key for the whole platform — it is about the APPLICANT. */
export const I_SCORE_FACT_KEY = 'i_score';

/**
 * An I-SCORE TIER TABLE — the share of the worked-out figure counted at each bureau score.
 *
 * Rows are `IncomeBand`, misnamed `incomeEGP` and all: the field carries a PERCENTAGE here,
 * and the naming is kept because the v30.3.0 migration MOVED nine products' stored tables out
 * of `incomeAssumption.stepParams.iscore_band` rather than rewriting them.
 *
 * It was a rule SLOT until then (`I_SCORE_BAND_SLOT`, deleted with it), reachable only by a
 * program whose rule is a step pipeline — 17 of 71. It is program-level policy now, so every
 * program type states one: `incomeAssumption.iScoreTiers` on a bank program, `iScoreDefaults`
 * on the surrogate product it falls back to.
 */
export interface IScoreTiers {
  bands: IncomeBand[];
  /**
   * The percentage a blank score counts — the "No I-Score" class. The shared table states it
   * (the class with no range on Manage values), and a bank program that overrides the classes
   * states it with the rest. Absent = a blank score counts 100%.
   */
  noScorePercent?: string;
}

/** A surrogate product's own workspace: the calculation, and everything reachable from it. */
export interface SurrogateProductDetail extends SurrogateProductSummary {
  incomeRule: IncomeAssumptionConfig | null;
  /**
   * The maximum-loan grid this product's blueprint declares, or `null`.
   *
   * The same object the catalog name's response carries, from the same resolver on the
   * server — the product's page renders it and authors the amounts against it, and a bank
   * program reads it to draw the same grid.
   */
  cap: ProductCapShape | null;
  /** The amounts every new program starts that grid from. `null` = none stated yet. */
  capDefaults: MaxLoanByFactRow[] | null;
  /** The DBR caps every new program starts from. `null` = none stated yet. */
  dbrDefaults: DbrDefaults | null;
  /**
   * The loan duration every program under this product falls back to. `null` = none, and
   * each program must then state its own.
   *
   * INHERITED, not copied: changing it moves every program that states no months, and
   * clearing it is refused while any does (`SURROGATE_PRODUCT_TENOR_IN_USE`).
   */
  tenorDefaults: TenorDefaults | null;
  /**
   * The loan SIZE every program under this product falls back to. `null` = none, and each
   * program must then state its own.
   *
   * INHERITED on exactly the terms the duration above is, and cleared under the same refusal
   * (`SURROGATE_PRODUCT_LOAN_AMOUNTS_IN_USE`).
   */
  loanAmountDefaults: LoanAmountDefaults | null;
  /**
   * The INTEREST RATE every program under this product falls back to. `null` = none, and
   * each program must then state its own — which, since the wizard stopped asking, means a
   * seed or the API.
   *
   * INHERITED on exactly the terms the size above is, and cleared under the same refusal
   * (`SURROGATE_PRODUCT_RATE_IN_USE`).
   */
  rateDefaults: RateDefaults | null;
  /** The default PLAN tables every program that opted in reads. */
  planDefaults: PlanDefaults | null;
  /**
   * The I-Score TIERS every program under this product falls back to, or `null` when it
   * states none — in which case those programs multiply by 100%.
   */
  iScoreDefaults: IScoreTiers | null;
  /** The form it was compiled from, or `null` when it was authored by hand. */
  template: ProductTemplate | null;
  valueSources: ValueSourceMap;
  names: Array<{
    key: string;
    /** What the name is called. A key that resolves to no row falls back to itself. */
    labelEn: string;
    labelAr: string;
    programs: ProgramUnderName[];
  }>;
}

/**
 * WHAT A PRODUCT ASKS THE APPLICANT — the wire shape of step ①'s board.
 *
 * Mirrors `backend/src/bank-programs/dto/product-asks.dto.ts`. One response for the read and
 * for both writes, so the screen absorbs a whole board per click rather than re-reading
 * three things that can disagree about what one tick did.
 */
/**
 * Why an untick is refused. No `blueprint_owned` — an ask that came with the product IS
 * removable; the server tombstones its row instead of deleting it so the seed cannot put it
 * back. Where the ask came from is `ProductAsk.source`, which is provenance, not a gate.
 */
export type ProductAskDetachReason = 'read_by_own_rule' | 'fact_still_read';

/**
 * The four question types, as the ask board's wire shape carries them.
 *
 * Declared here rather than imported from `features/lookups`: a feature bundle must not
 * reach into another feature's service for a type (the reach this repo has been undoing),
 * and the four values are the Prisma enum — they are the contract, not a copy of a decision
 * made somewhere else. Only two of them can ever be a FACT; the other two are listed on the
 * board precisely so the grid can say why they cannot.
 */
export type AskQuestionType = 'SINGLE_SELECT' | 'MULTI_SELECT' | 'NUMERIC' | 'TEXT';

/** One thing this product reads: a fact, the question behind it, and where it is asked. */
export interface ProductAsk {
  factKey: string;
  /** `blueprint` came with the predefined product. Rendered as provenance; still removable. */
  source: 'blueprint' | 'operator';
  /** `null` when the fact reads no question — broken, and rendered as broken. */
  questionCode: string | null;
  questionLabelAr: string;
  questionLabelEn: string;
  questionType: AskQuestionType | null;
  questionActive: boolean;
  /** The registry list its options came from, when they came from one. Derived server-side. */
  listType: string | null;
  parentListType: string | null;
  /** Other products reading the same fact — what makes an untick's consequence visible. */
  alsoAskedBy: string[];
  detach: { ok: boolean; reason?: ProductAskDetachReason; meta?: Record<string, unknown> };
}

/**
 * Why a pool question cannot be a fact. Served, never derived here — one authority.
 *
 * One value left. Every question type is readable now (a key table over option codes, a
 * band table over a number, the presence of a text answer) and the six domain refusals —
 * the declared salary, the loan being asked for, one itemised debt, the derived bank axes —
 * are gone: what a fact MEANS is the operator's decision on this board. What remains can
 * only appear if the schema grows a type the platform has no reader for.
 */
export type AskIneligibleReason = 'unsupported_type';

/** One pool question as the grid renders it. EVERY active question is listed. */
export interface AskPoolQuestion {
  code: string;
  labelAr: string;
  labelEn: string;
  type: AskQuestionType;
  isRequired: boolean;
  eligible: boolean;
  ineligibleReason?: AskIneligibleReason;
  /** The fact already reading this question — what a tick would JOIN rather than mint. */
  factKey: string | null;
  askedByThisProduct: boolean;
  askedByOtherProducts: string[];
}

/**
 * What an applicant who picks one of this product's catalog names actually answers.
 *
 * Counted server-side off the customer payload itself, never re-derived here: a second
 * derivation on this screen is how a screen comes to report a narrowing other than the one
 * being served.
 */
export interface ProductAskServed {
  programNameKey: string;
  category: LoanCategory;
  servedTotal: number;
  servedRequired: number;
  servedQuestionCodes: string[];
}

export interface ProductAsksBoard {
  productKey: string;
  labelAr: string;
  labelEn: string;
  active: boolean;
  capOnly: boolean;
  asks: ProductAsk[];
  pool: AskPoolQuestion[];
  /** One row per catalog name and loan type this product is sold under. */
  served: ProductAskServed[];
  /**
   * Fact keys the product's own calculation reads.
   *
   * The half the ask set cannot answer: a rule may read a fact nobody filed, and an ask may
   * exist that the calculation does not read yet. Both are legitimate.
   */
  factsReadByRule: string[];
  /** Every fact the engine needs answered for this product — see `NeededFact`. */
  needed: NeededFact[];
  /** Loan types a live catalog name sells this product in. Empty: nothing can be asked. */
  soldIn: LoanCategory[];
}

/**
 * `asked` covered · `platform` answered by a platform question · `notAsked` a question
 * exists but this product does not ask it (or not in every loan type it is sold in) ·
 * `parked` the question is switched off · `noQuestion` / `noFact` nothing to ask yet.
 */
export type NeededFactStatus =
  | 'asked'
  | 'platform'
  | 'notAsked'
  | 'parked'
  | 'noQuestion'
  | 'noFact';

export type NeededFactReader =
  | { kind: 'calculation' }
  | { kind: 'plan'; table: string }
  | { kind: 'cap' }
  | { kind: 'program'; programCode: string; table: string };

/** Mirrors the server's `NeededFactDto` (`bank-programs/dto/product-asks.dto.ts`). */
export interface NeededFact {
  factKey: string;
  status: NeededFactStatus;
  questionCode: string | null;
  labelAr: string;
  labelEn: string;
  readBy: NeededFactReader[];
  shape: 'choice' | 'number' | 'unknown';
  derivedFrom: string | null;
  actionable: boolean;
}

export interface NeededWriteResult {
  asked: string[];
  created: string[];
  skipped: { factKey: string; code: string }[];
  published: boolean;
  state: ProductAsksBoard;
}

export interface AskWriteResult {
  changed: {
    factKey: string;
    factCreated: boolean;
    factBound: boolean;
    askAdded: boolean;
    askRemoved: boolean;
    factDeleted: boolean;
    /** Whether a questionnaire version was cut. */
    published: boolean;
  };
  state: ProductAsksBoard;
}

/** Mirrors the server DTO — see `matching/pipeline/additional-income.ts`. */
export interface AdditionalIncomeConfig {
  sources: { factKey: string; percent: string }[];
  capPercentOfBasic?: string;
}

export interface IncomeAssumptionConfig {
  strategy: IncomeAssumptionStrategy;

  /**
   * Money the applicant earns beside the basic figure, counted at this bank's weight per
   * source and optionally capped as a share of the basic figure.
   *
   * A BANK policy, so it rides on both `amounts: 'own'` and `amounts: 'catalog'` — the
   * catalog states the calculation, not what a bank does with somebody's rent.
   */
  additionalIncome?: AdditionalIncomeConfig;

  /**
   * Whose figures the tables below are.
   *
   *   'own'      this bank typed them. The default, and what every saved program
   *              written before this field existed means — so ABSENT reads as `'own'`.
   *   'catalog'  they belong to the program NAME, and the server strips them before
   *              storing. Editing the catalog then moves this program's income.
   *
   * Only a bank program carries this. A catalog name's figures are its own by
   * definition, and the API drops the field from a catalog write.
   */
  amounts?: 'catalog' | 'own';

  keyTable?: IncomeKeyTableRow[];
  bands?: IncomeBand[];
  scalar?: { value: string; unit: 'percent' | 'multiplier' };

  // --- a step pipeline (`strategy: 'steps'`) ---
  //
  // Declared rather than cast at the point of use. Every reader of a catalog rule needs
  // these, `StepFigures` has always declared them, and the three computeds that reach for
  // them were each casting through a one-off structural type — four places agreeing by
  // hand about a shape the API has always sent.

  /**
   * STRUCTURE, and the catalog name's alone: which steps run, in what order, against
   * which facts. Merged onto every program under the name on every read; a bank program
   * never stores it, and the API strips it if one is sent.
   */
  steps?: RuleStep[];
  gates?: RuleGate[];
  /** Whether the last step yields an income or a borrowing ceiling. */
  output?: ProductRuleOutput;
  /**
   * Catalog-owned. `'exclusive'` when a bank program picks ONE of the product's ways of
   * reaching the figure (the default when absent); `'combined'` when the ways are the terms
   * of one method the program fills whole — see `@shared/income-rule/product-rule-ways.ts`.
   */
  waysAre?: 'exclusive' | 'combined';
  /**
   * BANK-owned: which way this program sells, as that way's slot id (`primary` · `alt` ·
   * `alt__<fact>`). Present on every surrogate program under a product — a single-way
   * product's is `primary`, recorded by the wizard without asking.
   */
  wayId?: string;
  /**
   * FIGURES, by step id and gate id. The bank's half — and on a CATALOG rule, the
   * defaults every bank under the name starts from.
   */
  stepParams?: Record<string, StepFigures>;

  /**
   * FR-012 — DBR cap used when the recognised income came FROM this rule. (0, 100].
   *
   * On a SURROGATE PRODUCT's rule this is the default every bank program under it reads when
   * it states none of its own (`withInheritedDbrCap` on the server).
   *
   * `null` is a WRITE-ONLY spelling and means "clear it": an absent key tells the server to
   * keep whatever is stored, so the two cannot be merged. A response never carries it.
   */
  dbrCapPercentOverride?: string | null;
  /**
   * THIS BANK's I-Score tiers. Absent = it states none and the product's apply; `null` CLEARS
   * a stored table, which is how "back to the product's tiers" is spelled — absent and `null`
   * cannot mean the same thing on a partial write.
   */
  iScoreTiers?: IScoreTiers | null;
  /** FR-013 — `required_document` keys this method demands. Warning only. */
  requiredDocuments?: string[];
  /** How a surrogate figure combines with a declared salary. Absent = replace. */
  combinationRule?: 'lesser_of' | 'greater_of';

  // --- legacy, read-only ---
  incomeTable?: Array<{
    minYears?: number;
    maxYears?: number;
    minCDValueEGP?: string;
    assumedIncomeEGP?: string;
    incomeEGP?: string;
  }>;
  rankIncomeMap?: Record<string, string>;
  gradeIncomeMap?: Record<string, string>;
  cdIncomePercent?: string;
  cdIncomeMinEGP?: string;
  cdIncomePercentOfDeposits?: string;
  carInstallmentMultiplier?: string;
  carLoanAmountPercent?: string;
  creditCardLimitMultiplier?: string;
  bankStatementPercent?: string;
}

export interface FeesConfig {
  adminFeePercent: string;
  adminFeeDisplay?: string;
  adminFeeRangeMin?: string;
  adminFeeRangeMax?: string;
  stampDutyPercent: string;
  lifeInsurancePercent: string;
  lifeInsuranceMandatory: boolean;
  lifeInsuranceMinLoanEGP?: string;
  latePaymentFeePercent: string;
  payoffCashPercent: string;
  payoffBuyoutPercent: string;
  collateralReplacementFeeEGP?: string;
  collateralDecreaseFeeEGP?: string;
  /**
   * Comprehensive cover the bank requires on the car: a percent of its PRICE, every policy
   * year, keyed on the deposit the applicant puts down.
   *
   * Declared here rather than reached through a cast at the call site, so the wizard's carry
   * list and its editor are both typed (A15).
   */
  carInsuranceRateByFact?: FactGridConfig;
}

export interface BankProgramCreatePayload {
  /** Optional — server auto-generates when omitted (A33). */
  programCode?: string;
  bankName: string;
  bankId?: string;
  friendlyName: string;
  friendlyNameAr?: string;
  /** Predefined `program_name` catalog key — required; `friendlyName` derives from it. */
  programNameKey: string;
  programType: ProgramType;
  productCategory: string;
  isShariaCompliant?: boolean;
  /** v37.1.0 — car programs: what kind of car it finances. */
  carCondition?: CarCondition;
  /** Whose plan tables this program reads. Omit for this bank's own. */
  plansSource?: PlansSource;
  /** v37.8.0 — `'catalog'`: the server writes the catalog's DBR caps into `eligibility`. */
  dbrSource?: DbrSource;
  /** v36.4.0 — the bank's cases; `[]` clears them (full replacement). */
  cases?: ProgramCase[];
  operatorNotes?: string;
  operatorTips?: string[];
  requiredDocuments?: string[];
  /** v37.6.0 — documents the bank accepts but does not insist on. */
  optionalDocuments?: string[];
  tenor: TenorConfig;
  loanLimits: LoanLimitsConfig;
  pricing: PricingConfig;
  eligibility: EligibilityConfig;
  performanceCriteria?: PerformanceCriteriaConfig;
  incomeAssumption: IncomeAssumptionConfig;
  fees: FeesConfig;
  /**
   * Feature 011 / FR-032 — sparse dot-path → `'team_estimated'`.
   *
   * Sent on every save, including when empty: `{}` is the statement "nothing here is
   * a guess", and omitting it would leave a previously-flagged program flagged for
   * good.
   */
  valueSources?: ValueSourceMap;
}

export interface BankProgramUpdatePayload extends BankProgramCreatePayload {
  version: number;
}

export interface DeprecatedKeyDescriptor {
  fieldPath: string;
  key: string;
  enumerationType: string;
}

export interface BankProgramResponse {
  id: string;
  programCode: string;
  friendlyName: string;
  friendlyNameAr?: string | null;
  programNameKey?: string | null;
  bankName: string;
  bankId?: string | null;
  programType: ProgramType;
  productCategory: string;
  active: boolean;
  isShariaCompliant: boolean;
  /** v37.1.0 — `new` / `used` / `any` on a car program, null otherwise. */
  carCondition?: CarCondition | null;
  /** Whose plan tables this program reads. Absent reads as `'own'`. */
  plansSource?: PlansSource | null;
  /** v37.8.0 — whose DBR caps `eligibility` holds. Absent (older server) reads as `'own'`. */
  dbrSource?: DbrSource;
  /** v36.4.0 — the bank's cases, first match wins. Absent on an older server. */
  cases?: ProgramCase[];
  version: number;
  operatorNotes?: string | null;
  operatorTips: string[];
  requiredDocuments: string[];
  /** v37.6.0 — absent on a server older than the column. */
  optionalDocuments?: string[];
  tenor: TenorConfig;
  loanLimits: LoanLimitsConfig;
  /**
   * What this program itself states, exactly as stored — never the product's.
   *
   * The wizard saves by full replacement and posts this back, so it must stay the
   * programme's own: a merged rate would be copied onto the row on the next save and a
   * programme reading its product's price would silently freeze a copy. What it is actually
   * quoted at is `productRate` below.
   */
  pricing: PricingConfig;
  /**
   * The RATE the surrogate product behind this program's catalog name states, or `null`.
   *
   * Read-only, and what a programme with no rate of its own is quoted at. Optional so the
   * bundle still renders against a backend that has not deployed the field.
   */
  productRate?: RateDefaults | null;
  /**
   * The I-Score tiers the surrogate product behind this program's catalog name states, or
   * `null`. Read-only, and what a program with no tiers of its own is scored on. Optional for
   * the same reason `productRate` is.
   */
  productIScoreTiers?: IScoreTiers | null;
  /**
   * The SHARED I-Score table (v30.4.0) — the I-Score classes on Manage values. Applies when
   * neither the program nor its product states a table.
   */
  platformIScoreTiers?: IScoreTiers | null;
  eligibility: EligibilityConfig;
  performanceCriteria?: PerformanceCriteriaConfig | null;
  incomeAssumption: IncomeAssumptionConfig;
  fees: FeesConfig;
  /** Feature 011 — sparse dot-path → `'team_estimated'`; absent path = bank-stated. */
  valueSources?: ValueSourceMap;
  deprecatedKeys: DeprecatedKeyDescriptor[];
  /** Feature 011 — non-blocking findings from the save. Resolved through i18n (A22). */
  warnings?: Array<{ code: string; meta?: Record<string, unknown> }>;
  /** Feature 011 / FR-035 — this save switched a live program off. */
  deactivatedByEstimate?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BankProgramListRow {
  id: string;
  programCode: string;
  friendlyName: string;
  programNameKey?: string | null;
  bankName: string;
  productCategory: string;
  /**
   * How this program establishes the income. Optional so the bundle still renders against
   * a backend that has not deployed the field — an absent value shows no basis tag rather
   * than defaulting to "reads a payslip", which would mislabel the riskier case.
   */
  programType?: ProgramType;
  active: boolean;
  isShariaCompliant: boolean;
  baseRatePercent?: string | null;
  currentEffectiveRatePercent?: string | null;
  deprecatedKeyCount: number;
  version: number;
  updatedAt: string;
}

export interface ListBankProgramsQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  bankName?: string;
  active?: boolean;
  productCategory?: string;
  employmentType?: string;
  /** Filter to Islamic-finance programs, or explicitly to conventional ones. */
  isShariaCompliant?: boolean;
}

// --- Feature 010: banded DBR, duplicate ------------------------------------

/** One row of the income-banded DBR table (FR-016). */
export interface DbrBand {
  /** Inclusive upper bound on recognised monthly income; `null` = open-ended final band. */
  upToIncomeEGP: string | null;
  /** Decimal string, 1…100. */
  capPercent: string;
}

export interface DuplicateBankProgramPayload {
  programCode?: string;
  friendlyName: string;
  friendlyNameAr?: string;
  /** The copy's own name — the source's is taken at this bank (`BANK_PROGRAM_NAME_TAKEN`). */
  programNameKey?: string;
}

// --- Feature 011: value-source markers + the rule check --------------------

/**
 * Sparse map of config dot-path → `'team_estimated'` (FR-032).
 *
 * Two states, and only the non-default one is stored: an ABSENT path means the
 * bank stated the number. That is what keeps every pre-existing program live
 * (FR-037) — `{}` marks nothing estimated, so nothing goes dark on deploy.
 */
export type ValueSourceMap = Record<string, 'team_estimated'>;

/** The sample applicant the rule-check panel runs (data-model § 7). */
export interface IncomeRuleCheckSample {
  /** Admin-side sample age. Permitted here, never on a customer body (A31). */
  age: number;
  militaryGrade?: string;
  professorRank?: string;
  yearsInPractice?: number;
  monthsInJob?: number;
  creditCardLimitEGP?: string;
  cdValueEGP?: string;
  totalDepositsEGP?: string;
  bankStatementBalanceEGP?: string;
  carInstallmentEGP?: string;
  carLoanAmountEGP?: string;
  declaredMonthlySalaryEGP?: string;
  existingMonthlyObligationsEGP: string;
  requestedAmountEGP: string;
  tenorMonths: number;
}

export interface IncomeRuleCheckPayload {
  /** The ON-SCREEN draft, including unsaved edits (FR-028). */
  incomeAssumption: IncomeAssumptionConfig;
  sample: IncomeRuleCheckSample;
}

/**
 * The un-saved program a draft check runs against — the four blobs a quote reads.
 *
 * Not the whole create payload: a quote reads no program code, no bank name and no Arabic
 * friendly name, and a check that refused to run for want of one would be the disabled
 * button it replaces.
 */
export interface IncomeRuleDraftProgram {
  programNameKey?: string;
  productCategory: string;
  isShariaCompliant?: boolean;
  programType: ProgramType;
  tenor: TenorConfig;
  loanLimits: LoanLimitsConfig;
  pricing: PricingConfig;
  eligibility: EligibilityConfig;
  fees: FeesConfig;
}

export interface IncomeRuleDraftCheckPayload {
  program: IncomeRuleDraftProgram;
  incomeAssumption: IncomeAssumptionConfig;
  sample: IncomeRuleCheckSample;
}

export type IncomeOrigin =
  | 'declared'
  | 'surrogate'
  | 'declared_over_surrogate'
  | 'surrogate_over_declared'
  | 'none';

export interface IncomeRuleCheckResult {
  /** `null` ⇒ read `unresolvedReason`. NEVER rendered as a zero (FR-031). */
  resolvedIncomeEGP: string | null;
  origin: IncomeOrigin;
  unresolvedReason?:
    | 'fact_not_answered'
    | 'no_matching_row'
    | 'no_matching_band'
    | 'rule_unconfigured';
  dbrCapPercent: string;
  dbrCapSource: 'program_default' | 'rule_override';
  affordableInstallmentEGP: string | null;
  estimatedLoanAmountEGP: string | null;
  /**
   * Derived from the quote's own figures only — no eligibility rule is consulted,
   * so gating cannot re-enter the platform through this panel (FR-027, A33).
   */
  qualifies: boolean;
  unavailableReason?: string;
  matchedRow?: { key: string } | { fromInclusive: string; toExclusive: string | null };
}
