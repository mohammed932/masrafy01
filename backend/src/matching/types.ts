/**
 * Pure type definitions for the matching engine.
 * Constitution Principle V: ZERO imports from HTTP, DB, or side-effecting layers.
 * Decimal is imported from the runtime library type only (not Prisma namespace).
 */

import type { ProgramCondition } from './pipeline/program-conditions';
import type { ProgramCase } from './pipeline/program-cases';
import type { Decimal } from '@prisma/client/runtime/library';
import type {
  RateBandValue,
  DerivationChain,
  CascadeTraceStep,
  PricingCascadeLevel,
  LoanLimitCascadeLevel,
  TenorCascadeLevel,
} from '../bank-programs/cascade/cascade.types';
import type {
  GateParams,
  ProductRuleOutput,
  RuleGate,
  RuleStep,
  StepParams,
} from './pipeline/product-rule';
import type { MaxLoanByFactConfig } from './pipeline/max-loan-by-fact';
import type { FactGridConfig } from './pipeline/fact-grid';
import type { MaxLoanAdjustment } from './pipeline/max-loan-adjustments';
import type { RateBasis } from './pipeline/rate-basis';
import type { MortgageLimit, MortgageMostLimit } from './pipeline/mortgage-calculator';
import type { AdditionalIncomeConfig } from './pipeline/additional-income';
import type { IScoreTiers, IScoreTiersSource } from './pipeline/iscore';
import type { AnswerEffect } from './pipeline/answer-effects';

// ---------------------------------------------------------------------------
// Applicant Profile
// ---------------------------------------------------------------------------

export interface EmploymentProfile {
  employmentType: string;
  monthlyNetSalaryEGP: Decimal;
  monthsInJob: number;
  yearsInPractice?: number;
  professorRank?: string;
  militaryGrade?: string;
  salaryTransferType: string;
  companyName: string;
  companyType: string;
  bankCategory?: 'public' | 'commercial';
}

export interface ObligationsProfile {
  existingMonthlyObligationsEGP: Decimal;
  hasCurrentLoan: boolean;
  currentLoanRatePercent?: Decimal;
  monthsOnBookCurrentLoan?: number;
  bkt1HitWithinMonths?: number;
  bkt2HitWithinMonths?: number;
  hasPreviousRejection: boolean;
}

export interface AssetsProfile {
  cdAtABKValueEGP?: Decimal;
  totalDepositsAtABKValueEGP?: Decimal;
  bankStatementBalanceEGP?: Decimal;
  declaredAssetsValueEGP?: Decimal;
  creditCardLimitEGP?: Decimal;
  autoLoanAtOtherBankEGP?: Decimal;
  autoLoanAtABKEGP?: Decimal;
  carInstallmentEGP?: Decimal;
  ownsCompoundProperty?: boolean;
  clubMembership?: boolean;
}

export interface MortgageDetails {
  propertyValueEGP: Decimal;
  downPaymentEGP: Decimal;
  propertyType: string;
  isCompound: boolean;
  constructionStage: string;
}

export interface CarDetails {
  carValueEGP: Decimal;
  downPaymentEGP: Decimal;
}

export interface ApplicantProfile {
  age: number;
  loanPurpose: string;
  requestedAmountEGP: Decimal;
  /** Absent = quote at each programme's own maximum term. See `ApplyRequestDto`. */
  preferredTenorMonths?: number;
  priority: ApplicationPriority;
  nationalId?: string;
  employment: EmploymentProfile;
  /**
   * Which of the rules' inputs the customer actually ANSWERED (not defaulted). A rule whose
   * answer is still to come is not held against them (`match-gate.ts`).
   */
  answered?: { monthsInJob?: boolean; salaryTransfer?: boolean };
  obligations: ObligationsProfile;
  assets: AssetsProfile;
  mortgageDetails?: MortgageDetails;
  carDetails?: CarDetails;
  /**
   * The applicant's answer to every REGISTRY surrogate fact, by fact key.
   *
   * The generic half of what `employment.militaryGrade` / `assets.creditCardLimitEGP`
   * do for the four facts that were code constants. Those stay — they have other
   * readers (the card limit also feeds the obligation discount) and the four legacy
   * strategies still read them — but a fact an operator ADDS on Manage values has no
   * typed field to land in, and inventing one per fact is the release this map exists
   * to avoid.
   *
   * Absent key = not answered. Never defaulted, never zero: the resolver reports
   * `fact_not_answered` and the customer gets a stated reason rather than a price
   * derived from a number nobody gave us (FR-020).
   */
  surrogateFacts?: Readonly<Record<string, SurrogateFactValue>>;
  /**
   * The offer effects the applicant's answers switched on (v31.2.0) — "Owns a car = Yes →
   * max loan −10%". Built once per request by `answerEffectsFromAnswers`, the one function
   * preview and apply share, and applied by `quoteProgram` to every program it prices.
   * Absent or empty = no answer carries an effect, and the quote is byte-identical to before.
   */
  answerEffects?: readonly AnswerEffect[];
  /**
   * Per derived axis, the banks the applicant named — as bank slugs (`bankSlug()`), keyed
   * by the FACT the axis feeds (`bank_relationship`, `loan_is_topup`, `holds_other_product`).
   *
   * Not surrogate facts, because a fact is one value and each of these is the input to a
   * value that differs per program: the engine derives the column from the list and the bank
   * of the program it is quoting. Absent or empty reads as the standard column at every
   * bank — never a refusal (see `bank-relationship.ts`).
   *
   * THREE axes rather than one, because "top-up of a loan here", "holds another product
   * here" and "known here at all" are three different questions and a customer can answer
   * them differently at the same bank (spec §10.3).
   */
  bankAxisSlugs?: Readonly<Record<string, readonly string[]>>;
}

/**
 * One answered fact — one of the four shapes a bindable question can answer in.
 *
 * Mirrors `BINDABLE_QUESTION_TYPES` one-for-one:
 *   SINGLE_SELECT → `choice`   — one option code, a key into the bank's key table.
 *   NUMERIC       → `numeric`  — a value the bank's bands are searched with.
 *   MULTI_SELECT  → `choices`  — every code picked, in the order the applicant gave them.
 *                                Read as a key by `factLookupKeys`, which hands the table
 *                                all of them and lets ROW ORDER decide which one is read.
 *   TEXT          → `presence` — that a free-text question was answered, and nothing about
 *                                what it says. Keyed by the single reserved key
 *                                `PRESENCE_FACT_LOOKUP_KEY`, the same presence-only reading
 *                                Principle V already gives text in scoring; a bank cannot
 *                                enumerate prose in advance and A33 forbids keyword rules.
 *
 * A union rather than parallel optional fields, so two shapes cannot both be true and leave
 * a reader picking one.
 */
export type SurrogateFactValue =
  | { kind: 'choice'; optionCode: string }
  | { kind: 'numeric'; value: Decimal }
  | { kind: 'choices'; optionCodes: readonly string[] }
  | { kind: 'presence' };

// ---------------------------------------------------------------------------
// Bank Program snapshot (read-only input from feature 002 JSONB)
// ---------------------------------------------------------------------------

export type RateBandMap = Record<string, RateBandValue>;

export interface PricingConfig {
  isVariableRate: boolean;
  /**
   * How the quoted rate is charged — `'reducing'` (interest on the outstanding balance) or
   * `'flat'` (interest on the original principal for the whole tenor).
   *
   * Absent reads as `'reducing'`, which is what every program configured before this field
   * existed was priced by. Read it through `rateBasisOf` and never off this field directly,
   * so the engine, the offer and the admin cannot disagree about a stored row
   * (`pipeline/rate-basis.ts`).
   */
  rateBasis?: RateBasis;
  baseRatePercent?: string;
  currentEffectiveRatePercent?: string;
  rateByEmploymentType?: RateBandMap;
  rateBySeniority?: RateBandMap;
  rateByTransferType?: RateBandMap;
  rateByTenor?: RateBandMap;
  /**
   * The N-axis rate grid — down payment x tenor band x insurance, or anything else the bank
   * states (`fact-grid.ts`). FIRST in `PRICING_CASCADE_ORDER`; absent on every program stored
   * before it existed, so the cascade is unchanged for all of them.
   */
  rateByFact?: FactGridConfig;
  /**
   * Interest-free years (v37.0.0), keyed like `rateByFact`: when the loan's term fits inside
   * the years matched, the whole loan is priced at 0%. A longer term pays the matched rate.
   */
  interestFreeYearsByFact?: FactGridConfig;
  rateByDownPaymentPercent?: RateBandMap;
  rateByAssetValueBand?: RateBandMap;
  rateByLoanAmountBand?: RateBandMap;
}

export interface LoanLimitsConfig {
  minAmountEGP: string;
  maxAmountEGP: string;
  amountStepEGP?: string;
  maxByCDTier?: Array<{ minCDValueEGP: string; maxAmountEGP: string }>;
  maxByPropertyType?: Record<string, string>;
  maxByTransferType?: Record<string, string>;
  maxByEmploymentType?: Record<string, string>;
  /**
   * The program's maximum loan, keyed by an answer the applicant gave — the second table
   * nine source sheets print under "Loan Amount — Maximum".
   *
   * The GENERAL form of `maxByPropertyType` / `maxByTransferType` / `maxByEmploymentType`
   * above, which are three fixed axes and cannot reach a fourth: a city, a school type, a
   * branch, a company coding, a unit-price bracket. Those three stay — they are configured
   * on live programs and they resolve through the cascade — and this one is consulted
   * AFTER the cascade has settled, so a program may carry both and the lower wins.
   *
   * See `pipeline/max-loan-by-fact.ts` for why this is a program setting and not a second
   * path inside the income rule.
   */
  maxLoanByFact?: MaxLoanByFactConfig;
  /**
   * Adjustments that act on the CAP rather than on the income — "+10% for a second unit",
   * "50% on joint ownership" — applied in declared order after the cap table and before the
   * collateral ceiling.
   *
   * The counterpart of the income-side adjustments a product template compiles into the rule.
   * Which of the two a sheet line means is the bank's answer and is never inferred: see
   * `pipeline/max-loan-adjustments.ts` for the 300,000-EGP worked example.
   */
  maxLoanAdjustments?: MaxLoanAdjustment[];
  /**
   * The share of an asset's price this program finances — 40% against a 60% down payment, or
   * 80% of a unit's value.
   *
   * Read by `pipeline/ltv-ceiling.ts` against the price of what the program finances: the car
   * (`car_price`) on every program but a mortgage, the unit (`mortgage_unit_value`, v37.10.0)
   * on a mortgage program. Both are figures the applicant types exactly; until v37.10.0 a
   * mortgage's value was a bucket midpoint, and capping money by a midpoint is the defect
   * FR-018 exists to prevent.
   */
  ltvCeilingPercent?: string;
  /**
   * DEPRECATED, and carried rather than deleted: the engine reads `ltvCeilingPercent` only.
   * Stored rows keep it, the wizard passes it through untouched, and the read-only detail
   * page derives `100 − LTV` when it is absent — one figure, one authority.
   */
  minDownPaymentPercent?: string;
  /**
   * The financed share stated against the applicant's own answers — the deposit they are
   * putting down, and who owns the home they live in.
   *
   * Read FIRST by `pipeline/ltv-ceiling.ts`, with `ltvCeilingPercent` above as the fallback.
   * That order is load-bearing in both directions: a grid is the more specific statement, and
   * the scalar has to survive beside it because a build that cannot read a grid reads the
   * scalar — and an absent scalar means NO CLAMP AT ALL, not a conservative one.
   */
  ltvCeilingByFact?: FactGridConfig;
  /**
   * The program's FLOOR stated per answer. Composed by `max` against `minAmountEGP`, so it
   * only ever RAISES the floor — a bank's own minimum can never be undercut by a table.
   *
   * `onNoMatch: 'useFallback'` means the program's own `minAmountEGP` applies, which is what
   * every program without one does today.
   */
  minAmountByFact?: FactGridConfig;
  qualitativeReviewMaxEGP?: string;
}

export interface TenorConfig {
  minMonths: number;
  maxMonths: number;
  maxMonthsByEmploymentType?: Record<string, number>;
  /**
   * A term ceiling the bank states against the applicant's own answers — a model year, the
   * country the car was built in, the share they are putting down. Read as a CLAMP beside
   * the age-at-maturity one and composed by `min`, never as a cascade level: see
   * `cascade.evaluator.ts`'s `TenorConfig`.
   */
  maxMonthsByFact?: FactGridConfig;
  /**
   * A term FLOOR against the same answers, composed by `max` against `minMonths`.
   *
   * The sibling of `maxMonthsByFact`, and stated separately rather than as one row with two
   * figures because the two compose in opposite directions and a single half-filled row would
   * have to mean both "no floor" and "no ceiling" at once.
   */
  minMonthsByFact?: FactGridConfig;
  /**
   * The oldest a used car may be, in years, keyed against the same answers a term ceiling
   * reads — origin, dealer. Deliberately its OWN field rather than a second column on
   * `maxMonthsByFact`: that grid's cell is a TERM ceiling and this one is an AGE ceiling
   * compared against a different fact (`car_age_years`, not `car_model_year` directly), so a
   * shared cell could not state "84 months, 8 years old" without inventing a two-part value
   * no other grid on the platform carries.
   *
   * Read in `quote.ts` as a standalone REFUSAL check, not a clamp: an eligible car's term is
   * untouched by this field, and an ineligible one is refused (`VEHICLE_NOT_ELIGIBLE`)
   * regardless of what term was asked for — there is no "too old, but only for 84 months".
   */
  maxVehicleAgeYearsByFact?: FactGridConfig;
  /**
   * The oldest the car may be when the LAST instalment is paid, in years (2026-11-20): "model
   * year + term ≤ 14 years". Read in `quote.ts` as one more term ceiling — the term is cut to
   * (N − the car's age) years, and only a car with no term left is refused. Keyed like every
   * plan table: by the down payment first, then any answer (origin, dealer).
   */
  maxCarAgeAtEndYearsByFact?: FactGridConfig;
}

export interface EligibilityConfig {
  acceptedEmploymentTypes: string[];
  minAge: number;
  maxAge: number;
  selfEmployedMinAge?: number;
  selfEmployedMaxAge?: number;
  minMonthlyIncomeEGP: string;
  selfEmployedMinMonthlyIncomeEGP?: string;
  minMonthsInJob: number;
  acceptedSalaryTransferTypes: string[];
  /** Decimal string (0…100). Arrives from JSONB as a string — never a float. */
  dbrCapPercent: string;
  skipDbrCheck: boolean;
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
  minBankStatementBalanceEGP?: string;
  minAssetsValueEGP?: string;
  commercialBankIncomePercent?: string;
  publicBankIncomePercent?: string;
  companyType?: string[];
  minimumCreditCardHoldingMonths?: number;
  competitorCardMustBeUnsecured?: boolean;
  /** Feature 010 — optional income-band table, resolved against the same income
   *  figure every other quote figure uses (see `quoteProgram` step 3). */
  dbrBands?: DbrBand[];
  /**
   * The debt-burden cap per COARSE employment bucket, when a bank varies it that way.
   *
   * A real product does: one bank allows 50% of a salary and 40% of a self-employed
   * income, on the same program. `dbrBands` cannot say it — a band is keyed by income —
   * and expressing it as a haircut on the income would misreport the cap itself, which
   * every transparency surface shows.
   *
   * Keyed by the bucket `coarseEmploymentType()` produces (`salaried`, `self_employed`,
   * `retired`), so it reads the same vocabulary a program's `acceptedEmploymentTypes`
   * does. A bucket with no row falls through to the bands, then to the scalar — a
   * partial map narrows nothing.
   */
  dbrCapPercentByEmploymentType?: Record<string, string>;
  /**
   * v37.10.0 — the most THIS loan's instalment may take of the applicant's income, as a
   * percentage, beside the debt-burden cap on every instalment together (`dbrCapPercent`).
   *
   * The mortgage sheets state both: "the mortgage instalment at most 40% of income, all
   * instalments at most 50%". Generic, not mortgage-only (Principle II — a figure on the
   * program, never a category branch): any program may state one. Absent = no such cap, and
   * the debt-burden cap alone decides, exactly as before the field existed. Decimal string in
   * (0, 100]; anything else is ignored by the engine rather than capping at a figure nobody
   * wrote. Untouched by the catalog's debt-burden mirror (`dbr-mirror.ts` spreads it through).
   */
  installmentCapPercent?: string;
}

/**
 * Feature 010 — banded debt-burden ratio.
 *
 * Sits beside the scalar `dbrCapPercent`, never replacing it: a program with no
 * `dbrBands` keeps behaving exactly as before (FR-020). Upper bounds are
 * INCLUSIVE and the final band carries `upToIncomeEGP: null` (open-ended).
 * Authored per bank program: `bank_program.eligibility` is the only source
 * matching reads.
 */
export interface DbrBand {
  /** Inclusive upper bound of the band; `null` marks the open-ended final band. */
  upToIncomeEGP: string | null;
  /** Decimal string, 1…100. */
  capPercent: string;
}

export interface DbrSetting {
  dbrCapPercent: string;
  dbrBands?: DbrBand[];
  dbrCapPercentByEmploymentType?: Record<string, string>;
}

export interface PerformanceCriteriaConfig {
  requiredMOBMonths?: number;
  bkt1NoHitWithinMonths?: number;
  bkt2NoHitWithinMonths?: number;
  requireCurrentLoanStatus?: string;
}

/**
 * The BUILT-IN methods — the ones whose arithmetic lives in `resolveSurrogateIncome`
 * because it is more than a table lookup (a percent of a deposit, a multiple of an
 * instalment) or because it reads a profile field no question fills.
 *
 * Closed, and staying closed. A method that reads AN ANSWER and looks it up in the
 * bank's table needs no branch here — it is a registry fact, `fact:<key>`, and an
 * operator adds one on Manage values. The four legacy fact methods below are kept
 * verbatim because live programs' `strategy` tokens name them and an offer is
 * immutable (Principle I); they are not the pattern for the next one.
 */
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

export type BuiltinIncomeAssumptionStrategy = (typeof INCOME_ASSUMPTION_STRATEGIES)[number];

/**
 * The prefix that makes a strategy token name a REGISTRY FACT rather than a built-in
 * method: `fact:taxi_licence_class` reads the fact keyed `taxi_licence_class`.
 *
 * A namespaced token, not a `factKey` field beside the strategy, for one reason: every
 * existing reader — the offer's frozen `strategy`, the admin's method picker, the audit
 * payload, `stripForeignMethodConfig` — already switches on this one string. A parallel
 * field would leave each of them able to disagree about which method a rule is.
 */
export const FACT_STRATEGY_PREFIX = 'fact:';

export type FactIncomeAssumptionStrategy = `${typeof FACT_STRATEGY_PREFIX}${string}`;

/**
 * The token that says "this rule is a STEP PIPELINE" — many facts, a few generic
 * arithmetic ops, and an answer that may be a monthly income OR a borrowing ceiling.
 *
 * Not a member of `INCOME_ASSUMPTION_STRATEGIES`: that set is the closed list of
 * built-in METHODS, each with its own hand-written arithmetic in the resolver, and its
 * own comment says a new method that merely reads an answer must be a registry fact
 * instead. A step pipeline is neither — it is the shape a whole PRODUCT is expressed
 * in, and it earns a token of its own precisely so no reader can mistake it for a
 * twelfth method with a table.
 *
 * Defined here rather than in `matching/pipeline/product-rule.ts` so that module can
 * import it as a VALUE while this one imports only its types — this file imports
 * nothing at runtime (Principle V), which is what keeps the pair acyclic.
 */
export const PRODUCT_RULE_STRATEGY = 'steps';

export type ProductRuleStrategy = typeof PRODUCT_RULE_STRATEGY;

export type IncomeAssumptionStrategy =
  | BuiltinIncomeAssumptionStrategy
  | FactIncomeAssumptionStrategy
  | ProductRuleStrategy;

/** True when a rule is a step pipeline rather than a single-fact method. */
export function isProductRuleStrategy(strategy: string): strategy is ProductRuleStrategy {
  return strategy === PRODUCT_RULE_STRATEGY;
}

/** The `fact:<key>` token for a registry fact key. */
export function factStrategy(factKey: string): FactIncomeAssumptionStrategy {
  return `${FACT_STRATEGY_PREFIX}${factKey}`;
}

/**
 * The fact key a strategy token names, or `null` for a built-in method.
 *
 * `fact:` with nothing after it is `null`, not `''`: an empty key matches no registry
 * row, and returning it would have the resolver look one up and report "your fact is
 * missing" for a rule that is simply malformed.
 */
export function factKeyOf(strategy: string): string | null {
  if (!strategy.startsWith(FACT_STRATEGY_PREFIX)) return null;
  const key = strategy.slice(FACT_STRATEGY_PREFIX.length);
  return key.length > 0 ? key : null;
}

/** True for the built-in tokens — i.e. every method that predates the fact registry. */
export function isBuiltinIncomeStrategy(
  strategy: string,
): strategy is BuiltinIncomeAssumptionStrategy {
  return (INCOME_ASSUMPTION_STRATEGIES as readonly string[]).includes(strategy);
}

/** The two methods whose configuration is a table keyed by a registry member. */
export const KEY_TABLE_STRATEGIES = ['byProfessorRank', 'byMilitaryGrade'] as const;

/** The registry enumeration each key method draws its keys from (FR-006). */
export const KEY_TABLE_REGISTRY: Readonly<Record<(typeof KEY_TABLE_STRATEGIES)[number], string>> =
  Object.freeze({
    byProfessorRank: 'professor_rank',
    byMilitaryGrade: 'military_grade',
  });

/**
 * The four methods whose configuration is a band table. Two read years, two read
 * an EGP value — the band shape is identical, only the unit differs.
 *
 * `byCDValue` / `byTotalDeposits` accept EITHER a band table or the legacy
 * percent-of-value scalar; the resolver branches on which is present, so a legacy
 * row keeps its exact current output (FR-015).
 */
export const BAND_STRATEGIES = [
  'byYearsInJob',
  'byYearsInPractice',
  'byCDValue',
  'byTotalDeposits',
] as const;

/** The four methods configured by one number plus the unit it is applied in. */
export const SCALAR_STRATEGIES = [
  'byCarInstallment',
  'byCarLoanAmount',
  'byCreditCardLimit',
  'byBankStatementPercent',
] as const;

/** One row of a key table: a registry member and the income the bank assigns it. */
export interface IncomeKeyTableRow {
  key: string;
  /** Decimal string, > 0. Arrives from JSONB as a string — never a float (Principle I). */
  incomeEGP: string;
}

/**
 * One income band, half-open `[fromInclusive, toExclusive)`. `toExclusive: null`
 * marks the open-ended last band.
 *
 * Edges only, exactly the v14.0.0 numeric-scoring-band idiom, so a gap or an
 * overlap is unrepresentable rather than merely validated (research R6). Unlike
 * the scoring bands these need NOT cover −∞…+∞: a bank's value table may
 * legitimately start above zero, and a value below the first edge resolves to
 * `no_matching_band` — a stated reason, never a substituted zero (FR-020).
 */
export interface IncomeBand {
  fromInclusive: string;
  toExclusive: string | null;
  incomeEGP: string;
}

/**
 * Feature 011 — the CANONICAL self-describing income rule (FR-014).
 *
 * One object per program, written on every save. The legacy shapes below it are
 * upgraded on read by `normalizeIncomeAssumption()` — the `normalizeWeights`
 * precedent, which shipped without a migration (research R1). A new method needs
 * a new `strategy` token and nothing else: no column, no migration.
 *
 * Money is a Decimal STRING at every hop — admin form → DTO → JSONB → resolver,
 * which constructs the `Decimal` (Principle I / A3).
 */
export interface IncomeAssumptionConfig {
  strategy: IncomeAssumptionStrategy;

  /**
   * Money the applicant earns beside the basic figure, counted at the weight this bank gives
   * each source, and optionally capped as a share of the basic figure.
   *
   * A bank POLICY and never a catalog default: two banks selling one product weigh rent
   * differently, and inheriting a weight would count somebody's rent at a percentage their
   * bank never stated. Absent means the bank counts none of it, which is what every program
   * written before this field existed does (`additional-income.ts`).
   */
  additionalIncome?: AdditionalIncomeConfig;

  /**
   * THIS BANK's I-Score tier table — the share of the worked-out figure it counts at each
   * score. Absent means the bank states none, and the surrogate product's table applies
   * (`effectiveIScoreTiers`); absent on both sides multiplies by 100%.
   *
   * A bank POLICY like `additionalIncome` above, and stored on this blob for the same
   * reason `dbrCapPercentOverride` is: it is a statement about the income figure, not one
   * of the method's own tables. So it survives `stripForeignMethodConfig` on EVERY strategy
   * — which is the whole of what made the tiers reachable by a payslip program — and it is
   * carried across a figures-only write by `carryStoredPolicy`.
   *
   * NOT read by the income resolver. `quoteProgram` reads the RESOLVED pair off
   * `BankProgramSnapshot.iScoreTiers`, so the two sides are merged once, in the mapper,
   * like every other inherited field.
   */
  iScoreTiers?: IScoreTiers;

  /**
   * WHERE the figures below come from. Program rules only — a catalog name's own
   * rule is the source, so it never carries this.
   *
   *   'own'      the tables on this object are this bank's. The default, and what
   *              every row written before this field existed means: they all carry
   *              their own numbers, so ABSENT must read as `'own'` (see
   *              `normalizeIncomeAssumption`).
   *   'catalog'  the tables are the catalog program name's, merged in by
   *              `toBankProgramSnapshot`. `keyTable`/`bands`/`scalar` are STRIPPED
   *              before persist, so the program stores no copy and a catalog edit
   *              reaches it on the next quote.
   *
   * An explicit marker rather than "the table is empty", because those are two
   * different states: a program that inherits and a program whose operator has not
   * filled the table in yet must not save, resolve or read the same.
   *
   * The `strategy` is NOT inherited — it is copied from the name and enforced equal
   * to it (`PROGRAM_NAME_INCOME_PROOF_MISMATCH`), so every reader that switches on
   * a strategy keeps working against the program object alone.
   */
  amounts?: 'catalog' | 'own';

  // --- the step pipeline (`strategy: 'steps'`) ---------------------------------
  //
  // STRUCTURE (`steps` / `gates` / `output`) belongs to the catalog program NAME and is
  // merged onto every program under it by `effectiveIncomeRule` — always, not only when
  // the program takes catalog amounts. A bank cannot restate the shape of the product it
  // sells, so the two can never disagree about what it is.
  //
  // FIGURES live in `stepParams`, keyed by step id (and by gate id — a gate's floor is a
  // bank figure too). That is the whole of "a fifth bank is one config row".

  /** Catalog-owned. See `matching/pipeline/product-rule.ts`. */
  steps?: RuleStep[];
  /** Catalog-owned. A failed gate is a stated reason, never a filter. */
  gates?: RuleGate[];
  /** Catalog-owned. Says whether the last step is an income or a ceiling. */
  output?: ProductRuleOutput;
  /**
   * Catalog-owned. `'exclusive'` when a bank sells exactly ONE of the product's ways of
   * reaching the figure, `'combined'` when the ways are the terms of one method — see
   * `matching/pipeline/product-rule-ways.ts`.
   */
  waysAre?: 'exclusive' | 'combined';
  /**
   * BANK-owned: which of the product's ways THIS program sells, as the way's slot id
   * (`primary` · `alt` · `alt__<fact>`).
   *
   * A slot id and never an index. Indexes are positional and the ways may be added to and
   * removed from but never reordered, so an index would silently move onto a neighbour's
   * table; the slot id is already the prefix every one of this way's figures is filed under.
   *
   * STORED rather than derived from "which box has a figure", and the reason is not
   * tidiness: a program on `amounts: 'catalog'` stores no `stepParams` at all
   * (`stripInheritedAmounts` deletes the whole key), so there would be nothing local to
   * derive from — and that is precisely the case that needs the choice most, because the
   * compound catalog fills four heads. The wizard also has to render the choice before any
   * figure exists. "Which box did you type in" is a consequence; "which way does this bank
   * sell" is a decision, and storing the decision is what lets the save refuse the figures
   * that contradict it.
   *
   * Present on every surrogate program under a product — a single-way product's is `primary`
   * — and absent only on rows written before the rule went universal, which the backfills in
   * `20260904120000` and `20260907090000` are what make safe.
   */
  wayId?: string;
  /** Bank-owned figures by step id / gate id. Stripped when `amounts: 'catalog'`. */
  stepParams?: Record<string, StepParams & GateParams>;

  // --- canonical shapes (one per method family) ---

  /** Key methods only. Order follows registry display order. */
  keyTable?: IncomeKeyTableRow[];
  /** Range methods only. Ordered, gapless, last band open-ended. */
  bands?: IncomeBand[];
  /** Scalar methods only. `unit` documents the arithmetic the resolver applies. */
  scalar?: { value: string; unit: 'percent' | 'multiplier' };

  /**
   * FR-012 — the DBR cap to use when the recognised income CAME FROM this rule.
   * Applied only then: a surrogate figure is a bank's own estimate of capacity,
   * so a bank may cap it differently from a payslip it has seen.
   */
  dbrCapPercentOverride?: string;
  /** FR-013 — `required_document` registry keys this method demands. Warning only. */
  requiredDocuments?: string[];
  /** How a surrogate figure combines with a declared salary. Absent = replace. */
  combinationRule?: 'lesser_of' | 'greater_of';

  // --- LEGACY shapes, read-only ------------------------------------------------
  //
  // Still typed because three seeded programs carry them and the normalizer has to
  // accept them (`abk-egypt-2026.ts`). Nothing WRITES these any more: the save path
  // emits the canonical shape above. Do not add a reader for them outside
  // `income-rule-normalize.ts`, or the platform is back to two truths.

  /** Legacy years / value table: inclusive `[minYears, maxYears]`, or CD-value rows. */
  incomeTable?: Array<{
    minYears?: number;
    maxYears?: number;
    minCDValueEGP?: string;
    incomeEGP?: string;
    assumedIncomeEGP?: string;
  }>;
  /** Legacy `byProfessorRank` table. */
  rankIncomeMap?: Record<string, string>;
  /** Legacy `byMilitaryGrade` table. */
  gradeIncomeMap?: Record<string, string>;
  cdIncomePercent?: string;
  cdIncomePercentOfDeposits?: string;
  cdIncomeMinEGP?: string;
  bankStatementPercent?: string;
  carInstallmentMultiplier?: string;
  carLoanAmountPercent?: string;
  creditCardLimitMultiplier?: string;
}

/**
 * Where the income a quote ran on actually came from (research R5).
 *
 * Three requirements need this and none can derive it from a number: the offer
 * must record which side won (Principle I — frozen, not recomputed), the admin
 * check panel must say "no row matched" instead of showing a zero (FR-031), and
 * the per-rule DBR override applies ONLY when the income is surrogate-derived
 * (FR-012). Returning a bare `Decimal` forced every caller to re-derive it.
 */
export type IncomeOrigin =
  | 'declared'
  | 'surrogate'
  | 'declared_over_surrogate'
  | 'surrogate_over_declared'
  /**
   * The figure was derived from a collateral CEILING a product rule produced — the
   * unit, the membership, the vehicle. Frozen on the offer like every other origin
   * (Principle I): "2 000 000" alone does not say that the unit decided it, and a later
   * reader must not have to guess.
   *
   * Never combined with a declared salary. A collateral product does not read one, and
   * `greater_of` against a payslip would quote a ceiling the collateral never supported.
   */
  | 'ceiling'
  | 'none';

/** Why no income could be resolved. Never a substituted default (FR-020). */
export type IncomeUnresolvedReason =
  | 'fact_not_answered'
  | 'no_matching_row'
  | 'no_matching_band'
  | 'rule_unconfigured'
  /**
   * A product-rule gate refused — the down payment is under the floor, the contract is
   * too old, the applicant did not confirm which unit is theirs. Not priceable for this
   * product, which is a different fact from a broken table, and the gate's own
   * `reasonCode` says which gate (see `GATE_REASON_CODES`).
   */
  | 'gate_failed';

export interface IncomeResolution {
  /**
   * 0 when unresolved — callers MUST check `origin` rather than testing the
   * figure. A zero income and an unresolvable one produce the same number and
   * mean entirely different things to the admin who has to fix it.
   */
  incomeEGP: Decimal;
  origin: IncomeOrigin;
  strategy: IncomeAssumptionStrategy;
  /** Set only when `origin === 'none'`. */
  unresolvedReason?: IncomeUnresolvedReason;
  /** The DBR cap actually applied, and where it came from (FR-012, FR-027). */
  dbrCapPercent: Decimal;
  dbrCapSource: 'program_default' | 'rule_override';
  /**
   * The band the cap came from, or `null` for a scalar cap / a rule override.
   *
   * Carried so `quoteProgram` can take the whole cap resolution from here instead of
   * running `resolveDbrCap` a second time over the same income — the second run is
   * both waste inside the per-program match loop and a second chance to disagree
   * about a number the offer is about to freeze (Principle I).
   */
  dbrBandIndex: number | null;
  /**
   * Which row or band produced the figure, for the check panel's "traced to
   * exactly one configured value" claim (FR-030). Absent when the income is
   * declared or unresolved.
   */
  matchedRow?: { key: string } | { fromInclusive: string; toExclusive: string | null };
  /**
   * Set only when `origin === 'ceiling'`: the borrowing ceiling the product rule derived
   * from the applicant's collateral.
   *
   * Carried BESIDE `incomeEGP` rather than in it, because they are different quantities —
   * one is an amount, the other a monthly figure — and `quoteProgram` needs both: the
   * ceiling clamps the program maximum, and the income it implies (computed there, where
   * the rate and the final tenor are known) is what the DBR machinery spends.
   *
   * `incomeEGP` is 0 on a ceiling resolution for exactly the reason it is 0 on a miss:
   * this resolver cannot know the tenor. Callers MUST read `origin`.
   */
  ceilingAmountEGP?: Decimal;
  /** `output.baselineDbrPercent`, or the program's own cap when the rule states none. */
  ceilingBaselineDbrPercent?: Decimal;
  /** Set when `unresolvedReason === 'gate_failed'` — which gate, and its reason code. */
  gateId?: string;
  gateReasonCode?: string;
  /** Set when a product rule could not read a fact: the keys still missing. */
  missingFactKeys?: string[];
  /** The step-by-step figures, for the admin check panel. Never persisted. */
  productRuleSteps?: ReadonlyArray<{ id: string; op: string; valueEGP: string }>;
}

export interface FeesConfig {
  adminFeePercent: string;
  adminFeeMinEGP?: string;
  adminFeeMaxEGP?: string;
  /**
   * Flat stamp duty in EGP. Optional because no writer has ever set it — the
   * admin DTO writes `stampDutyPercent`, which is why stamp duty read `0.00` on
   * every offer produced before feature 010. Both are now honoured; see
   * `calculateFees`.
   */
  stampDutyEGP?: string;
  /** Stamp duty as a percent of the REQUESTED principal (never the fee-inflated one). */
  stampDutyPercent?: string;
  lifeInsurancePercent?: string;
  lifeInsuranceMinLoanEGP?: string;
  latePaymentFeePercent?: string;
  collateralFeeEGP?: string;
  feeWaiverEnabledAtRatePercent?: string;
  feeWaiverMinTenorMonths?: number;
  feeWaiverPenaltyRatePercent?: string;
  feeWaiverPenaltyMinTenorMonths?: number;
  insuranceWaiverPenaltyRatePercent?: string;
  insuranceWaiverPenaltyMinTenorMonths?: number;
  /**
   * COMPREHENSIVE COVER ON THE CAR: a percent of the car's PRICE, charged every year, for
   * every year of the loan — keyed on the deposit the applicant is putting down.
   *
   * The table IS the rule. A bank that demands cover below half the price states a row for
   * `[0, 50)` and none above it; the bank whose edge is 40% types 40. No threshold lives in
   * code, which is the only shape that survives the second bank: Suez Canal demands it on
   * its 20% and 30% tiers, HDB on E2/E3 (31%/41% down) and not on E5/E6, and ADIB prices an
   * insured and an uninsured column at every tier with no insured column at 60% at all.
   *
   * `'sharePercent'` (0 < n ≤ 100), never `'ratePercent'`: this is a share of a price, and
   * that kind's 999.9999 ceiling would accept a figure nobody can check by eye.
   *
   * NOT a fee in the `totalFinancedFees` sense — see `calculateFees`. It is money the
   * customer pays out to an insurer every year, not a charge folded into the principal, so
   * it changes no installment and no ceiling. Read by `pipeline/car-insurance.ts`.
   */
  carInsuranceRateByFact?: FactGridConfig;
}

export interface DeprecatedKeyWarning {
  enumerationType: string;
  deprecatedKey: string;
}

export interface BankProgramSnapshot {
  id: string;
  programCode: string;
  /** v37.1.0 — a car program finances `new`, `used` or `any`; null/absent off car. */
  carCondition?: string | null;
  bankName: string;
  /** Phase-1 spec: partner bank flag. Used by ranking as a final tiebreaker
   *  so identical primary-sort-key offers from featured banks rank first. */
  bankIsFeatured: boolean;
  friendlyName: string;
  programType: string;
  productCategory: string;
  active: boolean;
  /** Islamic-finance program. Carried onto every offer so the badge cannot go stale. */
  isShariaCompliant: boolean;
  /**
   * The program's product's OWN groups (v36.1.0): value key → class key, for the values the
   * product filed differently from the shared lists. Absent = the shared classes only.
   * Merged by `groupsFor`.
   */
  productParentKeys?: Readonly<Record<string, string>>;
  version: number;
  requiredDocuments: string[];
  /**
   * v37.6.0 — documents the bank accepts but does not insist on. Optional so a snapshot
   * built by hand (a draft check, the calculator's generic program) need not state it;
   * absent = none.
   */
  optionalDocuments?: string[];
  createdAt: Date;

  tenor: TenorConfig;
  loanLimits: LoanLimitsConfig;
  pricing: PricingConfig;
  eligibility: EligibilityConfig;
  performanceCriteria?: PerformanceCriteriaConfig;
  incomeAssumption: IncomeAssumptionConfig;
  fees: FeesConfig;

  /**
   * The I-SCORE TIER TABLE in force for this program, and whose it is — the program's own
   * when it states one, the surrogate product's when it does not, `undefined` when neither
   * does (which resolves to a 100% multiplier).
   *
   * RESOLVED, exactly like `tenor` and `loanLimits` above: `toBankProgramSnapshot` merges
   * the two sides on the one line the engine reads tiers from, so the engine cannot tell a
   * table the bank typed from one it is reading off the product. That is why `source` rides
   * along — the offer freezes it, and an admin looking at 80% cannot otherwise tell which
   * of the two answered.
   *
   * On EVERY program type. Until v30.3.0 the multiplier was four steps inside a surrogate
   * product's `incomeRule`, so 54 of 71 programs could not state a table at all — see
   * `pipeline/iscore.ts`.
   */
  iScoreTiers?: { readonly tiers: IScoreTiers; readonly source: IScoreTiersSource };

  /**
   * Feature 013 — the bank's eligibility conditions on the applicant's answers. Absent or
   * empty = none. A failure is a stated refusal in `quoteProgram`, never a filter.
   */
  conditions?: readonly ProgramCondition[];

  /**
   * v36.4.0 — the bank's CASES: combinations of answers that replace a figure (or refuse).
   * First match wins; absent or empty = none (`program-cases.ts`).
   */
  cases?: readonly ProgramCase[];

  /**
   * Set when the platform is withholding the calculation rather than the bank having
   * misconfigured one — today, only because the surrogate product the program's catalog
   * name links to is switched off.
   *
   * A string union rather than a boolean, so a second withholding cause never needs a
   * second field. Absent on every program that quotes, which is nearly all of them.
   */
  incomeRuleWithheld?: 'surrogate_product_retired';

  deprecatedKeys?: DeprecatedKeyWarning[];
}

// ---------------------------------------------------------------------------
// Match Result (engine output)
// ---------------------------------------------------------------------------

export interface CascadeTrace {
  matchedPricingLevel: PricingCascadeLevel;
  matchedTenorLevel: TenorCascadeLevel;
  matchedLoanLimitLevel: LoanLimitCascadeLevel;
  pricingDerivation?: DerivationChain;
  steps: CascadeTraceStep[];
  /**
   * The answer effects this quote applied (v31.2.0), frozen with the offer. Absent when
   * none applied — every offer written before the feature reads exactly as it did.
   */
  answerEffects?: AnswerEffect[];
  /** The bank's case this quote was priced under (`program-cases.ts`). Absent = none. */
  appliedCaseId?: string;
  /** Its position in the bank's list, from 1, as the operator reads it. */
  appliedCaseNumber?: number;
  /** True when the term fit inside the program's interest-free years and was priced at 0%. */
  interestFree?: boolean;
}

export interface FeesBreakdown {
  adminFeeEGP: string;
  adminFeeWaived: boolean;
  stampDutyEGP: string;
  lifeInsuranceEGP: string;
  lifeInsuranceWaived?: boolean;
  collateralFeeEGP?: string;
  feeWaiverPenaltyRatePercent?: string;
  insuranceWaiverPenaltyRatePercent?: string;
  effectiveRateAfterPenaltiesPercent: string;
  /**
   * Comprehensive cover the programme requires at this applicant's deposit, DISCLOSED.
   *
   * All four absent together on every programme that states no table, which is every
   * non-car programme and every car programme that has not opted in — so the breakdown of
   * an existing offer is byte-identical to what it was before this field existed.
   *
   * They are a DISCLOSURE, not a charge: none of them reaches `totalFinancedFeesEGP`, the
   * booked principal, the instalment or the debt-burden ratio. The customer pays this to an
   * insurer, once a policy year, outside the loan.
   */
  carInsuranceRatePercent?: string;
  /** The premium for ONE policy year: the car's price × the rate above. */
  carInsuranceAnnualEGP?: string;
  /** Policy years bought, `ceil(tenorMonths / 12)` — a 30-month loan buys three. */
  carInsuranceYears?: number;
  /** The annual premium × the years: what cover costs over the whole loan. */
  carInsuranceTotalEGP?: string;
}

export interface Offer {
  bankName: string;
  /** Mirror of the snapshot's `bankIsFeatured` — surfaced on the offer DTO so
   *  the mobile app can render a "FEATURED" chip without a second lookup. */
  bankIsFeatured: boolean;
  /** Mirror of the snapshot's `isShariaCompliant`, frozen at match time so the
   *  Islamic-finance chip on an old offer reflects the program as it then was. */
  isShariaCompliant: boolean;
  programFriendlyName: string;
  programCode: string;
  programVersion: number;
  effectiveRatePercent: Decimal;
  /**
   * Frozen with the offer, for the reason `isShariaCompliant` is: a program re-priced onto
   * the other basis later must not rewrite what an immutable offer meant (Principle I / A6).
   */
  rateBasis: RateBasis;
  monthlyInstallmentEGP: Decimal;
  requestedLoanAmountEGP: Decimal;
  effectiveLoanAmountEGP: Decimal;
  requestedTenorMonths: number;
  effectiveTenorMonths: number;
  feesBreakdown: FeesBreakdown;
  requiredDocuments: string[];
  /** v37.6.0 — the program's optional documents, frozen with the offer. */
  optionalDocuments: string[];
  matchReasons: string[];
  cascadeTrace: CascadeTrace;
  qualitativeReviewBadge: boolean;
  selfDeclared: boolean;
  /**
   * The applicant's borrowing ceiling at this program — see
   * `Quote.maxAffordableAmountEGP`. Present on every offer, not only DBR-reduced
   * ones. Compare against `effectiveLoanAmountEGP` to tell "this is all you can
   * get" apart from "you asked for less than you could have".
   */
  maxLoanAvailableEGP?: Decimal;
  /** Debt-burden ratio for this offer, percent (0..100). Surfaced so the
   *  per-bank weighted scorer can feed the COMPUTED `debt_burden` factor
   *  without re-deriving it (Principle V v4.1.0). */
  dbrPercent: Decimal;
  /** The cap `dbrPercent` was measured against — scalar or the matched band. */
  dbrCapPercent: Decimal;
  /** Which band resolved; `null` when the program uses the scalar cap. */
  dbrBandIndex: number | null;
  /**
   * Feature 011 — WHICH income this offer was priced on, and by which surrogate
   * method when one produced it. Carried onto the offer so the apply path can FREEZE
   * both (Principle I / A6): editing the program's table later must not rewrite what
   * an immutable offer meant.
   *
   * `null` when the income rule was never consulted — an `income_proof` program with
   * a declared salary. Saying `declared` there would claim a decision the engine did
   * not make, and a reader must render the absence rather than assume a value.
   */
  incomeOrigin: IncomeOrigin | null;
  incomeSurrogateStrategy: IncomeAssumptionStrategy | null;
  /**
   * The I-SCORE MULTIPLIER this offer was priced at, as a percentage, and whose tier table
   * produced it (`program` or `product`).
   *
   * Frozen for the reason `incomeOrigin` above is, and as sharply: the tiers are stated per
   * product and overridden per bank, and either can be retyped afterwards. An offer whose
   * amount a tier table cut by 20% would otherwise read as an unexplained cut, and
   * re-deriving the figure needs the score, the table AND the program's state as they all
   * were (Principle I / A6).
   *
   * BOTH `null` when no table was in force or the applicant left the optional question
   * blank. `100` is a REAL answer meaning "measured, and their score cost them nothing" —
   * absent is not `100`, and a reader must render the absence rather than assume a value.
   */
  iScoreFactorPercent: Decimal | null;
  iScoreTiersSource: 'program' | 'product' | 'platform' | null;
  /**
   * The collateral ceiling this offer was priced against, when a product rule derived one.
   * `null` for every income-based program — absent, not zero, because a zero would say the
   * collateral supports nothing.
   */
  collateralCeilingEGP: Decimal | null;
  /**
   * Which reduction decided this offer's amount, frozen with it (Principle I / A6).
   *
   * Computed on every quote since feature 010 and thrown away at the door: the customer was
   * shown a cut amount with nothing saying what cut it. Re-deriving it at read time is not
   * available — the program's limits, its LTV and the applicant's answers can all move.
   */
  bindingConstraint: BindingConstraint;
  /** The down payment this offer implies (car only), frozen for the same reason. */
  requiredDownPaymentEGP: Decimal | null;
  /**
   * v37.10.0 — the financed share applied, this loan's instalment as a share of income, and
   * the program's cap on that share; frozen for the reason `dbrCapPercent` is (Principle I / A6).
   * `null` when the quote carried none, and on every offer written before the columns.
   */
  ltvCeilingPercent: Decimal | null;
  installmentPercent: Decimal | null;
  installmentCapPercent: Decimal | null;
  /**
   * v37.10.1 — the price of what the program finances (the unit's value on a mortgage, the car's
   * price otherwise), the income the two ratios above were measured on, and the instalments the
   * applicant already pays that `dbrPercent` counted. Frozen so a mortgage offer can show the
   * share of the unit it finances and the income left each month (Principle I / A6).
   */
  assetPriceEGP: Decimal | null;
  recognisedIncomeEGP: Decimal | null;
  existingObligationsEGP: Decimal | null;
  /**
   * The longest term this program would have written for THIS VEHICLE, before the applicant's
   * age or the program's own floor touched it.
   *
   * Frozen for the reason `collateralCeilingEGP` is, and to the same end: the pair
   * (this, `effectiveTenorMonths`) is what lets a surface say "this bank finances a 2016 car
   * for at most 48 months, and your age brought that to 44", where the second number on its
   * own reads as an unexplained cut. Re-deriving it later is not available — the bank's
   * table, the applicant's answers and the platform's reading of both can all move.
   *
   * `null` when the program states no vehicle table, and on every offer written before the
   * column. Absent is NOT zero: a zero ceiling would mean the bank finances this car for no
   * time at all.
   */
  vehicleMaxTenorMonths: number | null;
}

export interface MatchResult {
  programCode: string;
  programVersion: number;
  eligible: boolean;
  passedChecks: string[];
  failedChecks: string[];
  offer?: Offer;
  /**
   * The quote the offer was built from (feature 010). Carried so the apply path
   * can persist the resolved DBR band + cap without recomputing them, and so
   * preview can serialise figures without a second engine pass.
   */
  quote?: Quote;
  /**
   * Set instead of `quote` when the program could not be priced. Carried so the
   * surface can LIST the program with an explanation rather than dropping it —
   * dropping it would make DBR a hard filter, which A33 forbids.
   */
  unavailable?: QuoteUnavailable;
}

export interface Suggestion {
  code: string;
  magnitude: number;
  programsUnlocked: number;
  suggestedValue?: string;
}

export interface NoMatchDetail {
  programCode: string;
  failedChecks: string[];
}

// ---------------------------------------------------------------------------
// Feature 010 — Quote (one program + one applicant → the figures a customer sees)
// ---------------------------------------------------------------------------

/**
 * Why the offered amount / tenor is what it is (FR-023). `requested_amount`
 * means nothing reduced the ask.
 */
export const BINDING_CONSTRAINTS = [
  'requested_amount',
  'program_max',
  'dbr_affordability',
  'tenor_max',
  /** The asked-for term was below the program floor and was stretched up to it. */
  'tenor_min',
  'age_at_maturity',
  /**
   * The amount was capped by the ceiling a product rule derived from the applicant's
   * collateral, below the program's own maximum. Ranked above `program_max`: that is the
   * more specific statement — the program would lend more, this unit will not carry more.
   */
  'collateral_ceiling',
  /**
   * The amount was capped by the program's own cap TABLE — the figure the bank states
   * against this applicant's answer (`loanLimits.maxLoanByFact`), below the program's flat
   * maximum. Ranked with `collateral_ceiling` for the same reason it outranks
   * `program_max`: "this program would lend more, this row does not" is the more specific
   * of the two statements, and it is the one an operator can act on.
   */
  'program_max_by_fact',
  /**
   * The amount was capped by the share of the car's price this program finances
   * (`loanLimits.ltvCeilingPercent` × the price the applicant stated), below the program's
   * own maximum. Ranked with `collateral_ceiling`: both say "the program would lend more,
   * this asset will not carry more", which is the more specific of the two statements and
   * the one that explains the down payment the customer has to find.
   */
  'ltv_ceiling',
  /**
   * The TERM was shortened by the ceiling this vehicle carries — the bank's own model-year /
   * origin / down-payment table (`tenor.maxMonthsByFact`).
   *
   * Ranked with `age_at_maturity`, because both shorten the term rather than cut the amount,
   * and both are the more specific statement than the program's flat `tenor_max`. When both
   * apply, whichever produced the FINAL term is the one reported — see `resolveTenor`.
   */
  'vehicle_tenor_cap',
  /**
   * v37.10.0 — the amount was cut so THIS loan's instalment stays within the program's
   * `eligibility.installmentCapPercent` of income, which bound before the debt-burden cap on
   * every instalment together did. Ranked with `dbr_affordability`: both are the income saying
   * "no more", and the customer can act on either the same way — a longer term or a smaller ask.
   */
  'installment_cap',
] as const;

export type BindingConstraint = (typeof BINDING_CONSTRAINTS)[number];

/**
 * Why a listed program carries no figures (FR-024). Returned inside a 200
 * response — the program is still listed and still scored. Mirrors the reason
 * codes in `common/errors/error-codes.ts`.
 */
export const FIGURES_UNAVAILABLE_REASONS = [
  'NO_RECOGNISED_INCOME',
  'OBLIGATIONS_EXCEED_ALLOWANCE',
  /** The DBR-affordable amount landed under the programme's floor. */
  'BELOW_PROGRAM_MIN_AMOUNT',
  /**
   * The applicant ASKED for less than this programme writes — or a collateral ceiling
   * clamped the request under its floor — with the debt burden never in question.
   *
   * Split from `BELOW_PROGRAM_MIN_AMOUNT` above, which keeps its original meaning. The two
   * read almost identically on a card and are opposite in what they ask of the applicant:
   * this one wants a BIGGER request, that one wants smaller obligations. While they shared
   * one code `reasonToCheckCode` mapped both to `dbr_exceeded`, so somebody asking for
   * 5,000 where the cheapest bank writes 15,000 was told their debt burden was too high
   * and offered `REDUCE_OBLIGATIONS` — advice that cannot work, for a cause they were
   * never told.
   */
  'REQUESTED_BELOW_PROGRAM_MIN_AMOUNT',
  'AGE_AT_MATURITY',
  'PROGRAM_MISCONFIGURED',
  /**
   * Feature 011 — the program's income rule reads a fact the applicant was never
   * asked, or skipped (FR-020). Distinct from `NO_RECOGNISED_INCOME`, which keeps
   * its meaning for every other cause: the two lead to DIFFERENT admin actions —
   * assign the question to the category vs. add the missing table row (research
   * R9). The program stays listed and stays ranked (FR-022, FR-024).
   */
  'SURROGATE_FACT_MISSING',
  /** The fact was answered, but no key matched / the value fell in no band. */
  'SURROGATE_NO_MATCHING_ROW',
  /**
   * A product-rule GATE refused this applicant for this product — the down payment is
   * below the bank's floor, the ownership contract is outside its window, the multi-unit
   * declaration was not confirmed.
   *
   * A "no figures" outcome, NOT a filter: the program stays listed and stays ranked, and
   * `QuoteUnavailable.gateReasonCode` names which of the closed platform reasons applied
   * so the surface can say WHY in the customer's own language. Reintroducing this as an
   * eligibility filter is forbidden (A33) — and would not fire anyway, since every
   * production path runs with `skipEligibility`.
   */
  'PRODUCT_RULE_GATE_FAILED',
  /**
   * The program states a maximum-loan table keyed by an answer, the applicant's answer has
   * no row in it, and the bank set `onNoMatch: 'reject'` on that table.
   *
   * A "no figures" outcome and NOT a filter, exactly like `SURROGATE_NO_MATCHING_ROW`
   * beside it: the program stays listed and stays ranked, and the reason names the admin
   * action — add the missing row, or switch the table to `useProgramMax`. Distinct from
   * `SURROGATE_NO_MATCHING_ROW` because that one is the INCOME rule's table and this one is
   * the program's cap table; the two lead to edits on two different screens.
   */
  'NO_MAX_LOAN_FOR_ANSWER',
  /**
   * The no-payslip product this program's catalog name takes its calculation from is
   * switched OFF, so the platform is withholding the calculation.
   *
   * A "no figures" outcome and NOT a filter: the program stays listed and stays ranked,
   * and the reason names the admin action — turn the product back on, or move the name
   * onto one that is live. Reintroducing it as an eligibility filter is forbidden (A33).
   *
   * It has to be its OWN reason rather than an absent rule. A single-fact product
   * (`byGrade`, `byProfessorRank`) whose rule merely went missing reaches
   * `income-resolver.ts`'s "no surrogate figure, a declared salary still carries the
   * quote" branch — and `monthly_income` is a required question, so essentially every
   * applicant has one. Omitting the rule would silently re-price the program off a
   * payslip the bank never agreed to lend against.
   */
  'SURROGATE_PRODUCT_RETIRED',
  /**
   * The program prices off a rate GRID, no cell matches this applicant, and the bank set
   * `onNoMatch: 'reject'`.
   *
   * Deliberately parallel in name and meaning to `NO_MAX_LOAN_FOR_ANSWER`: "the bank's table
   * has no row and the bank chose refusal". Distinct from it because the two lead to edits on
   * two different wizard steps — pricing against limits — which is the same reason that one
   * was split from `SURROGATE_NO_MATCHING_ROW`.
   *
   * A rate has no safe fallback, which is why `reject` must be available here at all: the
   * base rate is a figure no bank stated for this combination, over-quoting frightens the
   * customer, and under-quoting corrupts the DBR, the affordability ceiling and the shrink
   * loop that are all measured against the instalment — and then freezes them.
   *
   * Carries `missingFactKeys` when the miss was an unanswered axis, so a client can say
   * which questions to go back and answer rather than showing a blank card.
   */
  'NO_RATE_FOR_ANSWER',
  /**
   * The bank finances no car of this model year, origin, or at this down payment — its
   * `tenor.maxMonthsByFact` table has no row and the bank set `onNoMatch: 'reject'`.
   *
   * Its own reason rather than one of the three nearby ones, because each of those would say
   * something false: `AGE_AT_MATURITY` tells a thirty-year-old they are too old,
   * `SURROGATE_NO_MATCHING_ROW` is documented as the INCOME rule's table and sends the
   * operator to the product-catalog screen, and `PRODUCT_RULE_GATE_FAILED` claims a rule ran
   * when none did. This one is the customer-actionable sentence: a different car, or a
   * bigger deposit.
   */
  'VEHICLE_NOT_ELIGIBLE',
  /**
   * v37.14.0 — a MORTGAGE whose numbers break one of the client calculator's three limits
   * (`masrafy-mortgage-spec.md` §4): more than the financed share of the unit's value, this
   * instalment above its limit, or all instalments above theirs. `failedLimits` says which.
   *
   * A verdict, so `match-gate.ts` hides the program. The request is NEVER shrunk to fit (the
   * spec's pass/fail, operator's call 2026-12-27); `maxAffordableAmountEGP` carries the spec's
   * "most", which the customer is told when no bank fits.
   */
  'MORTGAGE_LIMITS_NOT_MET',
] as const;

export type FiguresUnavailableReason = (typeof FIGURES_UNAVAILABLE_REASONS)[number];

/**
 * Pure return value of `quoteProgram()`. Never persisted as-is: the apply path
 * copies it onto an immutable `BankOffer` (Principle I), preview and the
 * calculator serialise it as decimal strings at the API boundary.
 */
export interface Quote {
  /** After program max + DBR affordability. */
  offeredAmountEGP: Decimal;
  /** Offered amount − financed fees: what the customer actually receives. */
  cashToCustomerEGP: Decimal;
  /** Admin + insurance + stamp duty (+ collateral). */
  totalFeesEGP: Decimal;
  /** Computed on offered amount PLUS financed fees (FR-022a). */
  monthlyInstallmentEGP: Decimal;
  /** After the program tenor cap and age-at-maturity shortening. */
  effectiveTenorMonths: number;
  /** After fee / insurance waiver penalties. */
  effectiveRatePercent: Decimal;
  /**
   * The basis that rate was charged on. Reported so the figure can never be read as the
   * other basis — the same rate over the same tenor buys 22–29% more loan on a reducing
   * balance than flat.
   */
  rateBasis: RateBasis;
  /** installment × effectiveTenorMonths. */
  totalPayableEGP: Decimal;
  /** totalPayable − cashToCustomer. */
  totalCostOfCreditEGP: Decimal;
  /** (installment + existing obligations) ÷ recognised income × 100. */
  dbrPercent: Decimal;
  /** Resolved cap — scalar or the band that matched. */
  dbrCapPercent: Decimal;
  /** Which band resolved; `null` when the program uses the scalar cap. */
  dbrBandIndex: number | null;
  /**
   * The largest principal this applicant could borrow from this program at the
   * effective tenor and rate, INDEPENDENT of what they asked for:
   *
   *   maxEMI = income × dbrCap ÷ 100 − existing obligations
   *   max    = maxEMI × ((1+r)^n − 1) ÷ (r × (1+r)^n)      (r = 0 → maxEMI × n)
   *
   * Still clamped by the program ceiling and floored to the amount step. This is
   * a headroom figure, not an offer: `offeredAmountEGP` never exceeds the ask.
   * Zero means the existing obligations already consume the whole allowance.
   */
  maxAffordableAmountEGP: Decimal;
  bindingConstraint: BindingConstraint;
  /**
   * Car programs only: the most this program would finance against the stated price, before
   * affordability. Absent when the program states no LTV or the applicant stated no car.
   */
  ltvCeilingEGP?: Decimal;
  /**
   * v37.10.0 — the share of the asset's price that produced `ltvCeilingEGP` (the scalar or the
   * table row). Absent exactly when `ltvCeilingEGP` is. Frozen on the offer so a surface can say
   * "at most 80% of the unit's value" without re-reading a program that may have changed.
   */
  ltvCeilingPercent?: Decimal;
  /**
   * v37.10.0 — this loan's instalment as a percentage of the recognised income, two decimals.
   * The "this instalment" half of the pair `dbrPercent` is the "all instalments" half of.
   * Absent when the income is not positive (no ratio exists).
   */
  installmentPercent?: Decimal;
  /** v37.10.0 — the program's `eligibility.installmentCapPercent`, when it states one. */
  installmentCapPercent?: Decimal;
  /**
   * v37.10.1 — the price of what this program finances, as the applicant stated it
   * (`financedAssetPriceFor`: the unit's value on a mortgage, the car's price otherwise).
   * Absent when none was stated.
   */
  assetPriceEGP?: Decimal;
  /** v37.10.1 — the monthly instalments the applicant already pays, as the DBR counted them. */
  existingObligationsEGP: Decimal;
  /**
   * What the customer has to put in: the car's price less the cash this offer pays out.
   *
   * The reference's §1.2 in one number — a program's stated down payment is an eligibility
   * floor, and the debt burden can push the financed amount BELOW the LTV ceiling, which
   * raises the down payment the customer actually pays. Absent on every non-car quote.
   */
  requiredDownPaymentEGP?: Decimal;
  /** The term ceiling this vehicle carried, when the program states a table and a row matched. */
  vehicleMaxTenorMonths?: number;
  /**
   * Set only for a product rule whose answer is a CEILING: the amount the applicant's
   * collateral supports, before obligations.
   *
   * Reported so the apply path can FREEZE it on the immutable offer and every surface can
   * say "your unit supports 2 000 000, your existing payments leave 1 662 677" — two
   * numbers that explain each other, where the second alone reads as an unexplained cut.
   */
  collateralCeilingEGP?: Decimal;
  /** The income every figure above keys off (see `quoteProgram` step 3). */
  recognisedIncomeEGP: Decimal;
  /**
   * Feature 011 — where that income came from, when the income rule was consulted.
   *
   * `null` on an `income_proof` program whose applicant declared a salary: the rule
   * was never read, and reporting `declared` there would claim a decision the
   * engine did not make. The apply path FREEZES `origin` + `strategy` on the offer
   * (Principle I / A6) and the admin check panel reads `matchedRow` — neither
   * re-runs the resolver, so neither can reach a different answer.
   */
  incomeResolution: IncomeResolution | null;
  /** Whether `dbrCapPercent` above came from the program or the rule (FR-012). */
  dbrCapSource: 'program_default' | 'rule_override';
  /**
   * The I-SCORE MULTIPLIER this quote was priced at, as a percentage, and whose table
   * produced it. Both ABSENT when no table was in force or the applicant left the optional
   * question blank — which is not the same fact as a table that resolved to 100%, and is
   * why this is absent rather than defaulted (see `pipeline/iscore.ts`).
   *
   * Reported so the apply path can FREEZE the pair on the immutable offer, for the reason
   * `dbrCapPercent` is frozen: the tiers are stated per product and overridden per bank,
   * and either can be retyped after the offer is written (Principle I / A6). Re-deriving it
   * later would need the score, the table and the program's state as they all were.
   */
  iScoreFactorPercent?: Decimal;
  iScoreTiersSource?: IScoreTiersSource;
  /** Itemised, always — fees are never folded in silently (FR-031). */
  feesBreakdown: FeesBreakdown;
  cascadeTrace: CascadeTrace;
}

/**
 * A program that could not be quoted, with the reason. The program is still
 * LISTED — this is a "no figures" outcome, never a filter (Principle V / A33).
 */
export interface QuoteUnavailable {
  reason: FiguresUnavailableReason;
  /** Populated when `reason` is `PROGRAM_MISCONFIGURED`: the missing setting paths. */
  missing?: string[];
  /**
   * Populated for the affordability reasons (`OBLIGATIONS_EXCEED_ALLOWANCE`,
   * `BELOW_PROGRAM_MIN_AMOUNT`), where the applicant IS priceable — there is
   * simply no room left. Lets the surface say "your ceiling here is X against a
   * cap of Y" instead of showing an unexplained blank.
   */
  maxAffordableAmountEGP?: Decimal;
  dbrCapPercent?: Decimal;
  dbrBandIndex?: number | null;
  recognisedIncomeEGP?: Decimal;
  /**
   * Populated when `reason` is `PRODUCT_RULE_GATE_FAILED`: which gate, and the closed
   * platform reason code it carries. The id is for the admin (it names the row to fix);
   * the code is what every locale dictionary has a sentence for (Principle III).
   */
  gateId?: string;
  gateReasonCode?: string;
  /**
   * Populated when a product rule read a fact the applicant never answered — the keys of
   * the answers still missing. Lets the surface say "answer these" instead of "something
   * is missing", which is the whole point of decision 3.
   */
  missingFactKeys?: string[];
  /** Populated when `reason` is `MORTGAGE_LIMITS_NOT_MET`: which of the three limits broke. */
  failedLimits?: MortgageLimit[];
  /**
   * With `MORTGAGE_LIMITS_NOT_MET` (v37.14.1): what set `maxAffordableAmountEGP` — the share of
   * the unit's value a bank finances (`unit_value`) or the income allowance (`income`).
   */
  mostLimitedBy?: MortgageMostLimit;
}

export type QuoteOutcome =
  | { ok: true; quote: Quote }
  | { ok: false; unavailable: QuoteUnavailable };

export const APPLICATION_PRIORITIES = [
  'lowest_installment',
  'lowest_interest',
  'fastest_approval',
  'least_paperwork',
] as const;

export type ApplicationPriority = (typeof APPLICATION_PRIORITIES)[number];

/**
 * Stamped onto every `bank_offer.engineVersion`.
 *
 * It used to be the active `scoring_engine_version.version`. That registry existed only
 * to version scoring WEIGHTS and is gone; the column keeps its job — which engine build
 * priced this offer — and that is a fact about the code, so it lives in code. Bump it on
 * any change to the quote pipeline. Max 32 chars (`engineVersion` is VarChar(32)).
 */
export const MATCHING_ENGINE_VERSION = '2.4.0';
