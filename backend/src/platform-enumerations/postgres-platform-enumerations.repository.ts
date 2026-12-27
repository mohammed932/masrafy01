import { CAR_QUESTION_CODES } from '@/questionnaire/car-questions';
import { MORTGAGE_QUESTION_CODES } from '@/questionnaire/mortgage-questions';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { asProgramConditions, factsReadByConditions } from '@/matching/pipeline/program-conditions';
import { asProgramCases, factsReadByCases } from '@/matching/pipeline/program-cases';
import { BankProgramType, Prisma } from '@prisma/client';
import type { ProductTemplate } from '@/matching/pipeline/product-template';
import type { MaxLoanByFactRow } from '@/matching/pipeline/max-loan-by-fact';
import type { LoanCategory, PlatformEnumeration, QuestionType } from '@prisma/client';
import { normalizeIncomeAssumption } from '@/matching/pipeline/income-rule-normalize';
import {
  catalogPlansOf,
  catalogRuleOf,
  effectiveIncomeRule,
  effectiveProgramNameRule,
  inheritsCatalogAmounts,
} from '@/matching/pipeline/income-rule-inherit';
import type {
  CatalogIncomeRules,
  CatalogRuleResolution,
  LinkedProduct,
} from '@/matching/pipeline/income-rule-inherit';
import { ALL_LOAN_CATEGORIES, asLoanCategory, sortCategories } from '@/common/loan-category.util';
import { basesOfFlags, flagsOfBases, type IncomeBasis } from '@/common/income-basis.util';
import {
  factKeyOf,
  type IncomeAssumptionConfig,
  type FeesConfig,
  type LoanLimitsConfig,
  type PricingConfig,
  type TenorConfig,
} from '@/matching/types';
import { SURROGATE_FACTS_BY_STRATEGY } from '@/matching/pipeline/surrogate-fact-bindings';
import {
  factReaders,
  factsReadByIncomeRule,
  factsReadByFees,
  factsRefusingWhenUnanswered,
  factSurfacesOfProgram,
  type FactSurfaceRead,
  type FactReaderProgramRow,
  factsReadByLoanLimits,
  factsReadByPricing,
  factsReadByTenor,
  type FactReader,
} from '@/matching/pipeline/fact-readers';
import { isReservedFactKey } from '@/matching/pipeline/fact-question-eligibility';
import { BANK_AXES, bankAxisByFactKey } from '@/matching/pipeline/bank-relationship';
import { CAR_MODEL_YEAR_FACT_KEY } from '@/matching/pipeline/car-details';
import type { NarrowingScope } from '@/questionnaire/validation/question-scope';
import { enabledWhenGate } from '@/questionnaire/validation/question-visibility';
import { PrismaService } from '@/infra/prisma/prisma.service';
import {
  EnumerationMember,
  EnumerationType,
  PlatformEnumerationsRepository,
  BINDABLE_QUESTION_TYPES,
  isBindableQuestionType,
  childTypesOf,
  isDeletableType,
  type BindableQuestionType,
  type BoundQuestion,
  type DbrDefaults,
  type IncomeBasesByCategory,
  type ParentKeyMove,
  type ProgramNameIncomeRuleRow,
  type ProgramUnderName,
  type SurrogateProductListRow,
  type SurrogateFactBinding,
  type EnumerationTypeDefinition,
  type EnumerationTypeDefinitions,
  type QuestionLockScopeWithReaders,
  type QuestionReadPart,
  type QuestionReader,
} from './platform-enumerations.repository';
import type { EnumerationTypeDef } from '@prisma/client';
import { asTenorDefaults, statesOwnTenor } from '@/matching/pipeline/tenor-inherit';
import {
  asIScoreTiers,
  effectiveIScoreTiers,
  statesOwnTiers,
  type IScoreTiers,
} from '@/matching/pipeline/iscore';
import { I_SCORE_FACT_KEY } from '@/matching/pipeline/product-template';
import { I_SCORE_CLASS_TYPE } from '@/matching/pipeline/iscore-classes';
import { Decimal } from '@prisma/client/runtime/library';
import {
  asLoanAmountDefaults,
  statesOwnLoanAmounts,
} from '@/matching/pipeline/loan-amount-inherit';
import type { LoanAmountDefaults, StoredLoanLimits } from '@/matching/pipeline/loan-amount-inherit';
import { asRateDefaults, statesOwnRate } from '@/matching/pipeline/rate-inherit';
import type { RateDefaults, StoredPricing } from '@/matching/pipeline/rate-inherit';
import {
  asPlanDefaults,
  effectivePlanFees,
  effectivePlanLoanLimits,
  effectivePlanPricing,
  effectivePlanTenor,
  inheritsProductPlans,
  type PlanDefaults,
} from '@/matching/pipeline/plan-inherit';
import type { StoredTenor, TenorDefaults } from '@/matching/pipeline/tenor-inherit';

/** Prisma row → the domain shape, keeping Prisma's type out of the service layer (A8). */
function toTypeDefinition(row: EnumerationTypeDef): EnumerationTypeDefinition {
  return {
    key: row.key,
    labelAr: row.labelAr,
    labelEn: row.labelEn,
    descriptionAr: row.descriptionAr,
    descriptionEn: row.descriptionEn,
    icon: row.icon,
    exampleAr: row.exampleAr,
    exampleEn: row.exampleEn,
    parentTypeKey: row.parentTypeKey,
    fallbackParentKey: row.fallbackParentKey,
    deletable: row.deletable,
    onValuesRail: row.onValuesRail,
    systemOnly: row.systemOnly,
    active: row.active,
    sortOrder: row.sortOrder,
    surrogateProductKey: row.surrogateProductKey,
    mirrorQuestionId: row.mirrorQuestionId,
  };
}

export interface CreateEnumerationInput {
  type: string;
  key: string;
  labelAr: string;
  labelEn: string;
  parentKey?: string | null;
  sortOrder?: number;
  /** Loan categories to assign at creation. Empty / omitted = parked. */
  categories?: readonly LoanCategory[];
  /**
   * How the new name is MEANT to be sold, under every category above — the create
   * screen asks once, the detail screen's tabs refine it afterwards. Omitted means
   * `['payslip']`, which is what a name meant before the column existed.
   */
  incomeBases?: readonly IncomeBasis[];
  /**
   * `program_name` only — the surrogate product the new name links to. Resolved by the
   * service against live products before it gets here; `null`/omitted = states its own rule.
   */
  surrogateProductKey?: string | null;
  /** `i_score_class` only — the score range, inclusive. Validated by the service. */
  rangeFrom?: number | null;
  rangeTo?: number | null;
  /** `i_score_class` only — the share of the income the class counts, a decimal string. */
  incomePercent?: string | null;
  createdBy: string;
}

/** One entry's new assignment set, for the bulk write. */
export interface EnumerationCategoryAssignment {
  enumerationId: string;
  categories: readonly LoanCategory[];
}

/**
 * One active pool question, as the ask board on a product's step ① needs it.
 *
 * Its own row type rather than a reuse of the questionnaire's, because it carries the fields
 * the ask door decides on and nothing else needs: `id`, and `isRequired`, which the board shows
 * because a product that starts asking a REQUIRED question makes every applicant of its programs
 * answer it.
 */
/** Feature 012 — see `questionUsageInputs`. */
export interface QuestionUsageInputs {
  questions: {
    id: string;
    code: string;
    labelAr: string;
    labelEn: string;
    type: QuestionType;
    isRequired: boolean;
    enabledWhen: unknown;
    optionCodes: string[];
    /** The loan types that ask it of everyone (opt-in rows excluded). */
    categories: LoanCategory[];
  }[];
  facts: {
    id: string;
    key: string;
    labelAr: string;
    labelEn: string;
    active: boolean;
    systemOnly: boolean;
    surrogateProductKey: string | null;
    boundQuestionCode: string | null;
    askedByProducts: string[];
  }[];
  programs: {
    programCode: string;
    bankName: string;
    friendlyName: string;
    category: string;
    programNameKey: string | null;
    productKey: string | null;
    /** The grids are the product's plan tables, not the programme's own. */
    plansFromProduct: boolean;
    /** The EFFECTIVE tables (plan merge applied) — what the quote reads. */
    tables: FactReaderProgramRow;
    surfaces: Map<string, FactSurfaceRead[]>;
  }[];
  rules: { type: string; key: string; incomeRule: unknown; factKeys: string[] }[];
  platformIScoreMovesIncome: boolean;
}

export interface FactCandidateQuestionRow {
  id: string;
  code: string;
  labelAr: string;
  labelEn: string;
  type: QuestionType;
  isRequired: boolean;
}

/** How many programs behind one name prove income each way, under one loan category. */
export interface IncomeBasisCount {
  /** Programs typed `income_proof` — they read a payslip. */
  payslip: number;
  /** Programs typed `income_surrogate` — the bank works the income out. */
  noPayslip: number;
}

/**
 * How a catalog name is actually being SOLD, per name key — what the list screen
 * needs to count the no-payslip programs behind a name, and to say which of those are
 * still missing the bank's own income table.
 *
 * Derived from `bank_program`, never stored — what banks DID with the name. The
 * catalog's own per-pair basis (`EnumerationMember.incomeBases`) says what the name is
 * MEANT for, and the two are allowed to disagree: this one is a report, so it can never
 * refuse anything, and neither can that one any more (v16.4.0 removed the save-time
 * rejection a stale tick could trigger).
 */
export interface ProgramNameUsage {
  programs: number;
  banks: number;
  /** Programs typed `income_surrogate` — the no-payslip ones. */
  noPayslipPrograms: number;
  /**
   * No-payslip programs that assume NO income yet: the program says there is no
   * payslip, but the rule still reads whatever salary the applicant typed, because
   * the bank's own table was never entered. The silent failure feature 011 exists to
   * close — an unconfigured table produces no figure and says nothing.
   */
  noPayslipProgramsWithoutTable: number;
  /**
   * The same split, broken down by the loan category the program is sold under —
   * what the catalog name's per-category tabs render.
   *
   * Per category, not one total, because the name detail screen is four tabs and the
   * answer genuinely differs between them: "Doctor Loans" can be a payslip personal
   * loan at one bank and a no-payslip business loan at another, and a single figure
   * would report both tabs the same. Categories with no program are ABSENT rather
   * than zeroed — the tab then says "no bank offers this yet", which is a different
   * sentence from "0 read a payslip".
   */
  byCategory: Partial<Record<LoanCategory, IncomeBasisCount>>;
}

/**
 * One surface that still names a registry key, and how many rows there are.
 *
 * A LIST of named sources rather than one total, because the number alone never
 * tells the operator what to go fix: "12" is a repointing job when it is bank
 * programs and an unfixable one when it is stored applications. `source` is the
 * table, machine-readable — the client localises it, nothing here emits English
 * to a caller (Principle III).
 */
export interface EnumerationReference {
  source: string;
  count: number;
}

export interface EnumerationTypeStats {
  type: string;
  total: number;
  active: number;
  deprecated: number;
  /**
   * Whether a row of this type can be hard-deleted at all.
   *
   * A delete is only offered where `countReferences` can enumerate every reader — no
   * enumeration key carries a foreign key, so a type whose readers are not enumerated would
   * be deleted into a dangle. Served so the admin can withhold the button instead of
   * rendering one that always answers 422.
   */
  deletable: boolean;
  /**
   * The KIND's definition, or `null` for a type that has rows but no definition row.
   *
   * `null` is reachable only on a database where something wrote a type outside the admin
   * API after the registry migration ran. Served rather than hidden: the operator can see
   * the orphan and name it, which is the only way to fix it — dropping it from the list
   * would make rows exist that no screen admits to.
   */
  definition: EnumerationTypeDefinition | null;
}

/**
 * The BUILTIN types `countReferences` has a bespoke counting branch for.
 *
 * No longer the delete gate — that moved to `enumeration_type_def.deletable`, seeded from
 * exactly this list by `20260826090000_enumeration_type_registry`, so day-one behaviour is
 * unchanged. What is left here is narrower and still code's business: which types the
 * `switch` below can count references for by NAME, because each needs a query against a
 * different table.
 *
 * A kind created by an operator has no branch and cannot: nothing in the platform reads it
 * by name, so its only references are its own children, which `countGenericReferences`
 * counts generically.
 *
 * Everything else (compounds, compound classes, and the ranks and grades a stored income rule
 * is keyed by) is retired by deactivating it, which is reversible and leaves the key readable
 * wherever it is still stored.
 */
export const BUILTIN_REFERENCE_COUNTED_TYPES: readonly EnumerationType[] = [
  'program_name',
  'product_category',
  'required_document',
  'governorate',
  'employment_type',
  'transfer_type',
  'surrogate_fact',
];

/** How long a kind's definition is cached. Same window as the member cache. */
const TYPE_DEF_TTL_MS = 60_000;

/**
 * Domain row returned to services / controllers — keeps Prisma's
 * `PlatformEnumeration` row type confined to this repository
 * (Constitution Principle X / A8).
 */
export interface EnumerationRow {
  id: string;
  type: string;
  key: string;
  labelAr: string;
  labelEn: string;
  active: boolean;
  systemOnly: boolean;
  deprecatedAt: Date | null;
  parentKey: string | null;
  surrogateProductKey: string | null;
  /**
   * `program_name` rows — does this name state a calculation of its OWN?
   *
   * The boolean, not the rule: nothing outside the engine reads a catalog rule from a LIST,
   * and shipping the blob would put a bank's cap tables in a response the admin board only
   * needs one bit from. `false` on every other type, which is true of them.
   *
   * Together with `surrogateProductKey` above it separates the two states an operator can
   * act on for a name sold without a payslip: linked to a product, states its own, or —
   * both null/false — quotes nothing at all.
   */
  hasOwnIncomeRule: boolean;
  sortOrder: number;
  /** `i_score_class` rows — the score range, inclusive. `null` on every other type. */
  rangeFrom: number | null;
  rangeTo: number | null;
  /** `i_score_class` rows — the income percentage, a decimal string. `null` elsewhere. */
  incomePercent: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Domain patch for `updateById` — translated to Prisma update input inside the repo. */
export interface EnumerationUpdatePatch {
  labelAr?: string;
  labelEn?: string;
  parentKey?: string | null;
  /**
   * Absent = leave the link alone, `null` = unlink, a key = link. All three reach here;
   * the service has already validated the key against live products.
   */
  surrogateProductKey?: string | null;
  sortOrder?: number;
  rangeFrom?: number | null;
  rangeTo?: number | null;
  incomePercent?: string | null;
  active?: boolean;
  /** When `true` AND `deprecatedAt` is currently null, the repository stamps `deprecatedAt = now`
   *  and forces `active = false`. */
  deprecate?: true;
  updatedBy: string;
}

/**
 * What a bound question is read as, everywhere it is read.
 *
 * One constant because the two readers — the member payload and the admin's per-page
 * map — must produce the same object: a screen that saw the options and a screen that
 * did not would disagree about whether a fact's table can be filled in.
 */
const BOUND_QUESTION_SELECT = {
  id: true,
  code: true,
  type: true,
  questionAr: true,
  questionEn: true,
  isActive: true,
  // What this question is GATED ON. Rides along because a gate is the questionnaire's own
  // statement of what kind of question it is, and the bank-program form has no other one:
  // "money the applicant also receives" is exactly the set gated on `additional_income`.
  enabledWhen: true,
  options: {
    where: { isActive: true },
    orderBy: [{ displayOrder: 'asc' }, { code: 'asc' }],
    select: { code: true, labelAr: true, labelEn: true },
  },
} as const satisfies Prisma.QuestionSelect;

/** The one type whose members bind a question; see `QUESTION_BOUND_ENUMERATION_TYPES`. */
const FACT_TYPE: EnumerationType = 'surrogate_fact';

interface CacheEntry {
  members: EnumerationMember[];
  expiresAt: number;
}

const CACHE_TTL_MS = 60_000; // 1 minute

/**
 * One JSONB blob → a rule, or `undefined`.
 *
 * Filtered in TypeScript rather than in the WHERE: the column can hold SQL NULL
 * (`Prisma.DbNull`) or the JSON literal `null` (`Prisma.JsonNull`), and both mean "no
 * rule". One predicate catches both; the Prisma filter needs the right one of the two
 * sentinels, and picking the wrong one fails OPEN — every row reads as ruled and a
 * `null` blob reaches the merge as a rule.
 *
 * Shared by the name read and the product read so the two cannot come to disagree
 * about what an empty rule looks like.
 */
function asIncomeRule(value: unknown): IncomeAssumptionConfig | undefined {
  if (value === null || typeof value !== 'object') return undefined;
  return value as IncomeAssumptionConfig;
}

/** The `payslip` / `noPayslip` pair as one assignment row stores it. */
type BasisFlags = { payslip: boolean; noPayslip: boolean };

/**
 * The basis a pair is BORN with, when the write is offering the name somewhere it
 * was not offered before.
 *
 * Three answers, in order, and the third is the one that changed. A create no longer
 * assigns any loan category (see `PlatformEnumerationsAdminService.create`), so the
 * FIRST pair a name ever gets is written by this function rather than by the create —
 * and a flat `['payslip']` there would have told the catalog that a name the operator
 * just linked to a surrogate product is sold against a payslip. The link is the row's
 * own column and is decided at create time, so it is the honest source for a pair that
 * has nothing else to inherit from.
 *
 *   1. the pair already existed → keep exactly what it held (a delete-then-insert must
 *      not re-set the basis of a pair the operator kept);
 *   2. some OTHER pair on the same name exists → inherit it. The dialog writes the basis
 *      flat across every loan type, so "what this name is sold as" is one answer, and a
 *      newly offered loan type joining at a different one would be a second answer nobody
 *      gave;
 *   3. nothing to inherit → derived from the surrogate-product link.
 */
function bornBasisFlags(
  before: ReadonlyMap<LoanCategory, BasisFlags>,
  category: LoanCategory,
  linkedToProduct: boolean,
): BasisFlags {
  const kept = before.get(category);
  if (kept) return kept;
  for (const sibling of before.values()) return sibling;
  return flagsOfBases(linkedToProduct ? ['no_payslip'] : ['payslip']);
}

@Injectable()
export class PostgresPlatformEnumerationsRepository
  extends PlatformEnumerationsRepository
  implements OnModuleInit
{
  private readonly logger = new Logger(PostgresPlatformEnumerationsRepository.name);
  private readonly cache: Map<string, CacheEntry> = new Map();
  /** One entry for the whole KIND registry — it is read as a set, never per key. */
  private typeDefCache: { defs: EnumerationTypeDefinitions; expiresAt: number } | null = null;

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async onModuleInit(): Promise<void> {
    const count = await this.prisma.platformEnumeration.count();
    if (count === 0) {
      throw new Error(
        'PlatformEnumeration table is empty. Run `npx prisma migrate deploy` to apply the seed.',
      );
    }
    this.logger.log(`PlatformEnumerations registry loaded (${count} members across DB).`);
  }

  async isAvailable(): Promise<boolean> {
    try {
      await this.prisma.platformEnumeration.findFirst({ select: { id: true } });
      return true;
    } catch {
      return false;
    }
  }

  async isActiveMember(type: string, key: string): Promise<boolean> {
    const row = await this.prisma.platformEnumeration.findUnique({
      where: { idx_platform_enumeration_type_key: { type, key } },
      select: { active: true, deprecatedAt: true },
    });
    return Boolean(row && row.active && row.deprecatedAt === null);
  }

  async isDeprecatedMember(type: string, key: string): Promise<boolean> {
    const row = await this.prisma.platformEnumeration.findUnique({
      where: { idx_platform_enumeration_type_key: { type, key } },
      select: { deprecatedAt: true },
    });
    return Boolean(row && row.deprecatedAt !== null);
  }

  async getActiveMembers(type: string): Promise<EnumerationMember[]> {
    const cached = this.cache.get(type);
    if (cached && cached.expiresAt > Date.now()) return cached.members;

    const rows = await this.prisma.platformEnumeration.findMany({
      where: { type, active: true, deprecatedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }],
      // Assignments ride along on the member so the bank-program builder can
      // filter its picker client-side. A `?category=` query param instead would
      // have to compose with this cache AND the admin's per-type signal store,
      // and the builder must re-filter the instant the operator changes the
      // product category — not on a refetch.
      //
      // The stored basis rides on the same assignment row, so a caller that wants
      // "how is this name meant to be sold" pays no extra query for it.
      include: {
        loanCategories: { select: { category: true, payslip: true, noPayslip: true } },
        // `surrogate_fact` only in practice, but included unconditionally: the column
        // is null on every other type, so a `where`-dependent include would buy one
        // saved join on rows that have nothing to join to, at the cost of two shapes
        // of member coming out of one mapper.
        boundQuestion: { select: BOUND_QUESTION_SELECT },
      },
    });
    const members: EnumerationMember[] = rows.map(toEnumerationMember);
    // Facts are the only type whose members bind a question, so only they can have a
    // parent list to derive. Gated here rather than inside, so no other type's read — the
    // questionnaire's and the mobile app's included — pays for the walk at all.
    if (type === FACT_TYPE) await this.attachOptionProvenance(members);
    this.cache.set(type, { members, expiresAt: Date.now() + CACHE_TTL_MS });
    return members;
  }

  /**
   * Fill each bound question's option PROVENANCE: which operator-managed list its options
   * come from, which list those are filed under, and the members of that parent list.
   *
   * All three derived on read and none of them stored — see `BoundQuestion` for why a
   * stored column would be a third statement of a twice-stated fact, on the wrong row.
   *
   * Resolved through `enumerationParentKeys()`, the SAME map a `factParentTable` step is
   * evaluated against, rather than through a second walk with its own idea of which list a
   * `parentKey` points into. That matters more than it looks: an inference here that
   * disagreed with the engine would offer the operator a class to state figures against and
   * then answer `no_matching_row` for every applicant who picked a value filed under it.
   *
   * Called only for the fact type, and only when a member actually binds an option list, so
   * the customer-facing enumeration reads pay nothing for it.
   */
  private async attachOptionProvenance(members: EnumerationMember[]): Promise<void> {
    const withOptions = members.filter((m) => (m.boundQuestion?.options?.length ?? 0) > 0);
    if (withOptions.length === 0) return;

    await this.attachOptionsEnumerationType(withOptions);

    // ── The AXIS pass, before the data walk ──────────────────────────────────────────
    //
    // What the option list SAYS its values are filed under, whether or not any of them are
    // filed yet. Read off the registry, which `typeDefinitions()` already has cached.
    //
    // This runs FIRST and, where it resolves, WINS — `parentOptions` becomes every live
    // class of the axis rather than only the classes some option happens to reference.
    // Both states the data walk gets wrong are states a screen must get right: a list with
    // an axis and nothing filed yet (the moment a product is authored — the data walk says
    // "no classes" and a picker filtering on it would hide the mechanism), and values
    // sitting in four of six classes (the bank could never state a figure for the other
    // two, and "two classes have no row" would be unreachable for the ones that need it).
    const defs = await this.typeDefinitions();
    const axisOf = new Map<EnumerationMember, string>();
    const axisTypes = new Set<string>();
    for (const m of withOptions) {
      const bound = m.boundQuestion;
      if (!bound?.optionsEnumerationType) continue;
      const axis = defs.get(bound.optionsEnumerationType)?.parentTypeKey ?? null;
      if (axis === null) continue;
      bound.parentAxisType = axis;
      axisOf.set(m, axis);
      axisTypes.add(axis);
    }
    if (axisTypes.size > 0) {
      // One read per distinct axis, and `getActiveMembers` is 60 s-cached, so a screen
      // holding six facts off one list pays for one.
      const membersByAxis = new Map<string, EnumerationMember[]>();
      for (const axis of axisTypes) membersByAxis.set(axis, await this.getActiveMembers(axis));
      for (const [m, axis] of axisOf) {
        const bound = m.boundQuestion;
        if (!bound) continue;
        bound.parentOptions = (membersByAxis.get(axis) ?? []).map((r) => ({
          code: r.key,
          labelAr: r.labelAr,
          labelEn: r.labelEn,
        }));
        bound.parentEnumerationType = axis;
      }
    }

    // ── The data walk, unchanged, for every fact the axis pass did not answer ────────
    //
    // Still needed and still correct: a list with no declared axis whose options happen to
    // carry a `parentKey`, and any question whose options belong to no recognised list at
    // all. `military_grade` and `professor_rank` take this branch exactly as before.
    const remaining = withOptions.filter((m) => !axisOf.has(m));
    if (remaining.length === 0) return;

    const parentOf = await this.enumerationParentKeys();
    const wanted = new Set<string>();
    for (const m of remaining) {
      for (const o of m.boundQuestion?.options ?? []) {
        const parent = parentOf[o.code];
        if (parent !== undefined) wanted.add(parent);
      }
    }
    if (wanted.size === 0) return;

    // Ordered once, then filtered per fact, so every fact's list reads in registry order.
    // `key` is unique per TYPE, so a key held by two lists yields two rows; the first under
    // this deterministic order labels it — a label, never a membership decision, because the
    // membership was already decided by the flat map above.
    const rows = await this.prisma.platformEnumeration.findMany({
      where: { key: { in: [...wanted] }, active: true, deprecatedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { type: 'asc' }, { key: 'asc' }],
      // `type` was already being SORTED by here and thrown away. Selecting it is what
      // lets a screen say WHICH list to add a missing class to, rather than only that a
      // class is missing.
      select: { key: true, labelAr: true, labelEn: true, type: true },
    });
    if (rows.length === 0) return;

    const seen = new Set<string>();
    const ordered = rows.filter((r) => (seen.has(r.key) ? false : (seen.add(r.key), true)));

    for (const m of remaining) {
      const mine = new Set<string>();
      for (const o of m.boundQuestion?.options ?? []) {
        const parent = parentOf[o.code];
        if (parent !== undefined) mine.add(parent);
      }
      if (mine.size === 0) continue;
      const bound = m.boundQuestion;
      if (!bound) continue;
      const mineRows = ordered.filter((r) => mine.has(r.key));
      bound.parentOptions = mineRows.map((r) => ({
        code: r.key,
        labelAr: r.labelAr,
        labelEn: r.labelEn,
      }));
      // Same rule as the child type: one type or none. Parents drawn from two lists is
      // not a list an operator can be sent to.
      const parentTypes = new Set(mineRows.map((r) => r.type));
      if (parentTypes.size === 1) bound.parentEnumerationType = [...parentTypes][0];
    }
  }

  /**
   * Which list each bound question's options came from, by COVERAGE.
   *
   * One query over every option code across every fact, then per fact: the type whose
   * active rows cover ALL of that fact's option codes. Coverage-of-all rather than
   * best-match, because a partial match is exactly the case where an answer to the
   * question has no row in the list — offering the operator that list to edit would
   * suggest the missing values are editable there when they are not.
   *
   * A code held by two types leaves the answer AMBIGUOUS, and ambiguous resolves to
   * nothing: naming one of them would be a coin-flip rendered as a fact.
   */
  private async attachOptionsEnumerationType(members: EnumerationMember[]): Promise<void> {
    const codes = new Set<string>();
    for (const m of members) for (const o of m.boundQuestion?.options ?? []) codes.add(o.code);
    if (codes.size === 0) return;

    const rows = await this.prisma.platformEnumeration.findMany({
      where: { key: { in: [...codes] }, active: true, deprecatedAt: null },
      select: { key: true, type: true },
    });
    if (rows.length === 0) return;

    const typesByCode = new Map<string, Set<string>>();
    for (const r of rows) {
      const set = typesByCode.get(r.key);
      if (set) set.add(r.type);
      else typesByCode.set(r.key, new Set([r.type]));
    }

    for (const m of members) {
      const options = m.boundQuestion?.options ?? [];
      if (options.length === 0) continue;

      // Start from the candidates for the first option and intersect down. A type that
      // survives every option is one that covers the whole question.
      let candidates = new Set<string>();
      let first = true;
      let covered = true;
      for (const o of options) {
        const forCode = typesByCode.get(o.code);
        if (forCode === undefined) {
          covered = false;
          break;
        }
        const next: Set<string> = first
          ? new Set<string>(forCode)
          : new Set<string>([...candidates].filter((t) => forCode.has(t)));
        candidates = next;
        first = false;
        if (candidates.size === 0) break;
      }

      // Exactly one, or nothing. Two surviving types means two lists both fully describe
      // this question, and there is no honest way to pick.
      if (covered && candidates.size === 1) {
        const bound = m.boundQuestion;
        if (bound) bound.optionsEnumerationType = [...candidates][0];
      }
    }
  }

  /**
   * The fact registry the ENGINE reads: active facts, bound to an active question of a
   * shape a table can be keyed by.
   *
   * Every filter here is load-bearing, and each drops a fact the engine could otherwise
   * "resolve" into a wrong number rather than into a stated reason:
   *   · inactive / deprecated fact — the operator retired it; its programs must report
   *     an unconfigured rule, not keep quoting off it
   *   · unbound or deleted question — there is no answer to read
   *   · inactive question — it has left the questionnaire, so no new application carries it
   *   · TEXT / MULTI_SELECT — nothing a key table or a band table can be keyed by
   */
  async surrogateFactRegistry(): Promise<SurrogateFactBinding[]> {
    const rows = await this.prisma.platformEnumeration.findMany({
      where: {
        type: FACT_TYPE,
        active: true,
        deprecatedAt: null,
        boundQuestion: { isActive: true, type: { in: [...BINDABLE_QUESTION_TYPES] } },
      },
      orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }],
      select: { key: true, boundQuestion: { select: { code: true, type: true } } },
    });
    return rows.flatMap((row) => {
      const q = row.boundQuestion;
      // Unreachable given the `where` above; narrowed rather than asserted, because a
      // `!` here would turn a future query edit into a runtime crash on the quote path.
      if (!q || !isBindableQuestionType(q.type)) return [];
      return [{ key: row.key, questionCode: q.code, type: q.type }];
    });
  }

  /**
   * Everything that reads one fact key, across every surface a fact key can live in.
   *
   * ONE answer to that question, shared by two callers who must never disagree:
   * `countReferences` (which decides whether the generic hard delete is refused) and the
   * untick on a product's step ① (which decides whether the fact row goes away with the
   * ask). Two implementations would diverge exactly once — on the op somebody added and
   * only taught one of the walks about.
   *
   * TWO SCANS AND A PURE WALK, rather than a JSON path filter per surface. Postgres cannot
   * index into a JSON array by path, so `steps[].fact` is not expressible as a `JsonFilter`
   * at all — which is precisely how the original single-token count came to miss every
   * pipeline. Both scans are narrowed to rows that carry a blob worth reading, and the
   * decision itself is `factsReadBy`, the function the rule validator already calls.
   *
   * Affordable at this scale (tens of programs, tens of stored rules) and it buys the
   * property that matters: a new op that names a fact is covered the day it is added.
   */
  async surrogateFactReaders(key: string): Promise<FactReader[]> {
    const [programs, rules, planRows] = await Promise.all([
      this.prisma.bankProgram.findMany({
        where: {
          OR: [
            { NOT: { incomeAssumption: { equals: Prisma.DbNull } } },
            { NOT: { loanLimits: { equals: Prisma.DbNull } } },
            // The grid surfaces. Without these two the scan would not even LOAD the rows
            // whose rate grid or vehicle ceiling reads the fact, and the delete guard would
            // report no reader for a fact a live program prices off.
            { NOT: { pricing: { equals: Prisma.DbNull } } },
            { NOT: { tenor: { equals: Prisma.DbNull } } },
          ],
        },
        select: {
          programCode: true,
          productCategory: true,
          programNameKey: true,
          plansSource: true,
          incomeAssumption: true,
          loanLimits: true,
          pricing: true,
          tenor: true,
          fees: true,
          conditions: true,
          cases: true,
        },
      }),
      this.prisma.platformEnumeration.findMany({
        where: {
          // Both rule-bearing kinds: a product's own calculation, and a catalog name's
          // grandfathered one. Literals, matching `programNameIncomeRules` above.
          type: { in: ['program_name', 'surrogate_product'] },
          NOT: { incomeRule: { equals: Prisma.DbNull } },
        },
        select: { type: true, key: true, incomeRule: true },
      }),
      // A THIRD read, and it is not the one above with more columns. That one is filtered to
      // rows carrying an income rule, and a catalog name that reads its product's carries
      // none of its own — so the link from a programme to the plan tables it actually prices
      // from would be filtered out of the very query meant to find its readers.
      this.prisma.platformEnumeration.findMany({
        where: { type: { in: ['program_name', 'surrogate_product'] } },
        select: { type: true, key: true, surrogateProductKey: true, planDefaults: true },
      }),
    ]);

    // WHOSE TABLES EACH PROGRAMME READS, resolved before the walk. A programme on
    // `plansSource: 'product'` stores no grid at all — its rate, term ceiling, financed share
    // and floor live on the product — so walking the raw row reports no reader and the guard
    // lets an operator delete or untick a fact a live programme prices off. The narrowing in
    // `narrowingScopeFor` merges for the same reason; this is the delete side of it.
    const plansByProduct = new Map<string, PlanDefaults | undefined>();
    for (const row of planRows) {
      if (row.type !== 'surrogate_product') continue;
      plansByProduct.set(row.key, asPlanDefaults(row.planDefaults));
    }
    const plansByName = new Map<string, PlanDefaults | undefined>();
    for (const row of planRows) {
      if (row.type !== 'program_name' || row.surrogateProductKey === null) continue;
      plansByName.set(row.key, plansByProduct.get(row.surrogateProductKey));
    }

    const resolved = programs.map((program) => {
      const plans =
        program.programNameKey === null ? undefined : plansByName.get(program.programNameKey);
      const src = program.plansSource;
      return {
        programCode: program.programCode,
        incomeAssumption: program.incomeAssumption,
        loanLimits: effectivePlanLoanLimits(
          (program.loanLimits ?? {}) as unknown as LoanLimitsConfig,
          src,
          plans,
        ),
        pricing: effectivePlanPricing(
          (program.pricing ?? {}) as unknown as PricingConfig,
          src,
          plans,
        ),
        tenor: effectivePlanTenor((program.tenor ?? {}) as unknown as TenorConfig, src, plans),
        // The COST surface, resolved on the same terms: a programme inheriting the product's
        // plans stores no cover table either, and an unresolved one reports no reader.
        fees: effectivePlanFees((program.fees ?? {}) as unknown as FeesConfig, src, plans),
        // Program policy, never inherited from a product (feature 013).
        conditions: program.conditions,
        // What a financed share is a share OF (v37.10.0): the unit on a mortgage program.
        productCategory: program.productCategory,
      };
    });
    return factReaders(key, { programs: resolved, rules });
  }

  /**
   * Feature 012 — everything the question screen's "Used by" readout is built from, in one
   * read: every pool question, every fact and what it is bound to, every ACTIVE programme
   * with WHERE it reads each fact (`factSurfacesOfProgram` on its EFFECTIVE tables — the same
   * plan merge `surrogateFactReaders` and `narrowingScopeFor` do), and every stored rule.
   *
   * Uncached: it backs refusals as well as a readout, and a reader added an hour ago must
   * show here before an operator unlinks the question it reads.
   */
  async questionUsageInputs(): Promise<QuestionUsageInputs> {
    const [questions, facts, programs, rules, planRows, platformTiers] = await Promise.all([
      this.prisma.question.findMany({
        where: { isActive: true },
        select: {
          id: true,
          code: true,
          questionAr: true,
          questionEn: true,
          type: true,
          isRequired: true,
          enabledWhen: true,
          options: { where: { isActive: true }, select: { code: true } },
        },
        orderBy: [{ displayOrder: 'asc' }, { code: 'asc' }],
      }),
      this.prisma.platformEnumeration.findMany({
        where: { type: FACT_TYPE },
        select: {
          id: true,
          key: true,
          labelAr: true,
          labelEn: true,
          active: true,
          systemOnly: true,
          surrogateProductKey: true,
          boundQuestion: { select: { code: true } },
          askedByProducts: {
            where: { detachedAt: null },
            select: { product: { select: { key: true } } },
          },
        },
        orderBy: { key: 'asc' },
      }),
      this.prisma.bankProgram.findMany({
        where: { active: true },
        select: {
          programCode: true,
          bankName: true,
          friendlyName: true,
          productCategory: true,
          programNameKey: true,
          plansSource: true,
          incomeAssumption: true,
          loanLimits: true,
          pricing: true,
          tenor: true,
          fees: true,
          conditions: true,
          cases: true,
        },
        orderBy: { programCode: 'asc' },
      }),
      this.prisma.platformEnumeration.findMany({
        where: {
          type: { in: ['program_name', 'surrogate_product'] },
          NOT: { incomeRule: { equals: Prisma.DbNull } },
        },
        select: { type: true, key: true, incomeRule: true },
      }),
      this.prisma.platformEnumeration.findMany({
        where: { type: { in: ['program_name', 'surrogate_product'] } },
        select: { type: true, key: true, surrogateProductKey: true, planDefaults: true },
      }),
      this.platformIScoreTiers(),
    ]);

    const plansByProduct = new Map<string, PlanDefaults | undefined>();
    for (const row of planRows) {
      if (row.type === 'surrogate_product')
        plansByProduct.set(row.key, asPlanDefaults(row.planDefaults));
    }
    const plansByName = new Map<string, PlanDefaults | undefined>();
    const productByName = new Map<string, string>();
    for (const row of planRows) {
      if (row.type !== 'program_name' || row.surrogateProductKey === null) continue;
      plansByName.set(row.key, plansByProduct.get(row.surrogateProductKey));
      productByName.set(row.key, row.surrogateProductKey);
    }

    return {
      questions: questions.map((q) => ({
        id: q.id,
        code: q.code,
        labelAr: q.questionAr,
        labelEn: q.questionEn,
        type: q.type,
        isRequired: q.isRequired,
        enabledWhen: q.enabledWhen,
        optionCodes: q.options.map((o) => o.code),
        // v35.0.0: a question carries no loan type — any program of any loan type may read it.
        categories: sortCategories([...ALL_LOAN_CATEGORIES]),
      })),
      facts: facts.map((f) => ({
        id: f.id,
        key: f.key,
        labelAr: f.labelAr,
        labelEn: f.labelEn,
        active: f.active,
        systemOnly: f.systemOnly,
        surrogateProductKey: f.surrogateProductKey,
        boundQuestionCode: f.boundQuestion?.code ?? null,
        askedByProducts: f.askedByProducts.map((a) => a.product.key),
      })),
      programs: programs.map((program) => {
        const plans =
          program.programNameKey === null ? undefined : plansByName.get(program.programNameKey);
        const src = program.plansSource;
        const inherited = src === 'product' && plans !== undefined;
        const tables = {
          programCode: program.programCode,
          incomeAssumption: program.incomeAssumption,
          loanLimits: effectivePlanLoanLimits(
            (program.loanLimits ?? {}) as unknown as LoanLimitsConfig,
            src,
            plans,
          ),
          pricing: effectivePlanPricing(
            (program.pricing ?? {}) as unknown as PricingConfig,
            src,
            plans,
          ),
          tenor: effectivePlanTenor((program.tenor ?? {}) as unknown as TenorConfig, src, plans),
          fees: effectivePlanFees((program.fees ?? {}) as unknown as FeesConfig, src, plans),
          conditions: program.conditions,
          productCategory: program.productCategory,
        };
        return {
          programCode: program.programCode,
          bankName: program.bankName,
          friendlyName: program.friendlyName,
          category: program.productCategory,
          programNameKey: program.programNameKey,
          productKey:
            program.programNameKey === null
              ? null
              : (productByName.get(program.programNameKey) ?? null),
          plansFromProduct: inherited,
          tables,
          surfaces: factSurfacesOfProgram(tables),
        };
      }),
      rules: rules.map((r) => ({
        type: r.type,
        key: r.key,
        incomeRule: r.incomeRule,
        factKeys: [...factsReadByIncomeRule(r.incomeRule)],
      })),
      // The shared bureau table moves every programme's income when any class is not 100%.
      platformIScoreMovesIncome:
        (platformTiers?.bands ?? []).some((band) => !new Decimal(band.incomeEGP).equals(100)) ||
        (platformTiers?.noScorePercent !== undefined &&
          !new Decimal(platformTiers.noScorePercent).equals(100)),
    };
  }

  /**
   * The question-scope inputs for one catalog program name under one loan type. See the
   * abstract for the contract.
   *
   * The facts a program reads come from its EFFECTIVE rule, never from the stored
   * `incomeAssumption` column. A program on `amounts: 'catalog'` carries no `steps` of its own —
   * the structure lives on the name — so reading the column would report exactly the programs
   * this feature exists for as needing nothing at all, and every question their calculation
   * reads would be narrowed away.
   *
   * The needed set is a union over every ACTIVE program filed under the name IN THE REQUESTED
   * LOAN TYPE, both income bases. Both bases, because a payslip program reads its facts only
   * through `loanLimits.maxLoanByFact` / `maxLoanAdjustments`, which is the whole reader set of a
   * cap-only product and would otherwise be invisible here — a cap that misses its answer falls
   * through `onNoMatch: 'useProgramMax'`, quoting ABOVE the bank's own table with nothing
   * reporting it — and because a customer who fetches on one basis and changes their mind is then
   * never under-asked. One loan type, because those are the programmes the applicant is quoted on
   * (v32.0.0): until then the loan-type assignment cut a union over all of them back down, and
   * with it gone a mortgage applicant would be asked what only the name's personal programme reads.
   *
   * The linked product's declared asks are unioned in where the product is what this loan type
   * sells under the name — a no-payslip programme there, or none yet — so a question an operator
   * ticked before any bank filled a figure is still asked and the product's own board does not lie.
   */
  async narrowingScopeFor(
    programNameKey: string,
    category: LoanCategory,
  ): Promise<NarrowingScope | null> {
    return (await this.narrowingScopeAndReaders(programNameKey, category))?.scope ?? null;
  }

  /**
   * `narrowingScopeFor`, and beside it which programme reads each question and through which
   * part (`QuestionReader`) — the one loop, so the admin's "why can't I remove this?" can never
   * name a reader the narrowing does not count, nor miss one it does (v37.13.0).
   */
  private async narrowingScopeAndReaders(
    programNameKey: string,
    category: LoanCategory,
  ): Promise<{
    scope: NarrowingScope;
    readers: ReadonlyMap<string, readonly QuestionReader[]>;
  } | null> {
    const [nameRow, factRows, allPrograms, addedRows, orderRows] = await Promise.all([
      this.prisma.platformEnumeration.findUnique({
        where: { idx_platform_enumeration_type_key: { type: 'program_name', key: programNameKey } },
        select: { active: true, deprecatedAt: true, incomeRule: true, surrogateProductKey: true },
      }),
      this.prisma.platformEnumeration.findMany({
        where: { type: FACT_TYPE },
        select: {
          key: true,
          boundQuestion: { select: { code: true } },
          // The tombstone rule, second reader. `ProductAsksRepository` owns the write side and
          // every other read of this table; the predicate is repeated rather than reached for
          // because that repository is unexported by design.
          askedByProducts: {
            where: { detachedAt: null },
            select: { product: { select: { key: true } } },
          },
        },
      }),
      this.prisma.bankProgram.findMany({
        where: { active: true, programNameKey },
        // All FIVE surfaces. A column left out here is a fact the narrowing cannot see, and
        // the question behind it is then dropped from the served questionnaire while the
        // programme goes on reading the answer (`fact-readers.ts`).
        // `plansSource` rides with them: the grids a programme reads may be the PRODUCT's, and
        // which copy applies is the only thing that column says.
        select: {
          programCode: true,
          friendlyName: true,
          friendlyNameAr: true,
          bankName: true,
          bank: { select: { nameEnglish: true, nameArabic: true } },
          programType: true,
          productCategory: true,
          incomeAssumption: true,
          loanLimits: true,
          pricing: true,
          tenor: true,
          fees: true,
          conditions: true,
          cases: true,
          plansSource: true,
        },
      }),
      // The operator's ticks for this loan type.
      this.prisma.programNameQuestionAddition.findMany({
        where: { category, enumeration: { type: 'program_name', key: programNameKey } },
        select: { question: { select: { code: true } } },
      }),
      // The program's own order for this loan type (`orderServed`).
      this.prisma.programNameQuestionOrder.findMany({
        where: { category, enumeration: { type: 'program_name', key: programNameKey } },
        orderBy: [{ position: 'asc' }, { questionId: 'asc' }],
        select: { question: { select: { code: true } } },
      }),
    ]);

    // Unknown or retired: there is no program to scope by. An unofferable name is refused
    // earlier, by `assertOfferedUnder`.
    if (nameRow === null || !nameRow.active || nameRow.deprecatedAt !== null) return null;
    // The programmes an applicant of THIS loan type is quoted on. None yet is not "no scope":
    // the name reads nothing, so it is served the fixed questions, the core and its ticks.
    const programs = allPrograms.filter((p) => asLoanCategory(p.productCategory) === category);

    const productKey = nameRow.surrogateProductKey;
    const productRow =
      productKey === null
        ? null
        : await this.prisma.platformEnumeration.findUnique({
            where: {
              idx_platform_enumeration_type_key: { type: 'surrogate_product', key: productKey },
            },
            select: {
              key: true,
              active: true,
              deprecatedAt: true,
              incomeRule: true,
              tenorDefaults: true,
              loanAmountDefaults: true,
              rateDefaults: true,
              planDefaults: true,
              iScoreDefaults: true,
            },
          });

    // The catalog rule the programs inherit their structure from, resolved exactly as the quote
    // path resolves it — a retired product still carries its figures, and asking its questions
    // is harmless while the quote itself refuses.
    const linked: LinkedProduct | undefined =
      productRow === null
        ? undefined
        : {
            key: productRow.key,
            active: productRow.active,
            deprecatedAt: productRow.deprecatedAt,
            rule: asIncomeRule(productRow.incomeRule),
            tenorDefaults: asTenorDefaults(productRow.tenorDefaults),
            planDefaults: asPlanDefaults(productRow.planDefaults),
            loanAmountDefaults: asLoanAmountDefaults(productRow.loanAmountDefaults),
            rateDefaults: asRateDefaults(productRow.rateDefaults),
            iScoreDefaults: asIScoreTiers(productRow.iScoreDefaults),
          };
    const resolution = effectiveProgramNameRule(asIncomeRule(nameRow.incomeRule), linked);
    const catalogRule = catalogRuleOf(resolution);
    // The product's PLAN tables, resolved once for the whole name. Per-programme below,
    // because whether they apply is the PROGRAMME's `plansSource`, not the name's.
    const plans = catalogPlansOf(resolution);

    const needed = new Set<string>();
    // Facts read by a refusal that an unanswered question skips (see `mustAnswerQuestionCodes`).
    const mustAnswer = new Set<string>();
    const platformTiers = await this.platformIScoreTiers();
    // Per programme, fact key → the parts that read it: the admin's explanation, never a gate.
    const readsByProgram: {
      program: (typeof programs)[number];
      parts: Map<string, Set<QuestionReadPart>>;
    }[] = [];
    for (const program of programs) {
      const reads = new Set<string>();
      const parts = new Map<string, Set<QuestionReadPart>>();
      readsByProgram.push({ program, parts });
      const note = (key: string, part: QuestionReadPart): void => {
        const held = parts.get(key);
        if (held === undefined) parts.set(key, new Set([part]));
        else held.add(part);
      };
      const read = (key: string, part: QuestionReadPart): void => {
        reads.add(key);
        note(key, part);
      };
      const effective = effectiveIncomeRule(
        (program.incomeAssumption ?? {}) as unknown as IncomeAssumptionConfig,
        catalogRule,
      );
      for (const key of factsReadByIncomeRule(effective)) read(key, 'income');
      // THE GRID SURFACES, RESOLVED FIRST. They used to be read straight off the stored row on
      // the grounds that "a grid is the BANK's own table and is never inherited from the
      // catalog" — true until plan defaults existed, and false the moment they did. A
      // programme on `plansSource: 'product'` stores NO grid: its rate, term ceiling,
      // financed share and floor all live on the product, so reading the raw row reports no
      // axes at all and every question behind one is dropped from the served questionnaire
      // while the programme goes on reading the answer. `fact-readers.ts` says an axis no
      // reader reports is invisible to this function, `check:question-scope`, the fact-delete
      // guard and the ask-untick guard AT ONCE — so the merge happens here, exactly as
      // `effectiveIncomeRule` above merges the income rule, and for the same reason.
      const src = program.plansSource;
      const loanLimits = effectivePlanLoanLimits(
        (program.loanLimits ?? {}) as unknown as LoanLimitsConfig,
        src,
        plans,
      );
      for (const key of factsReadByLoanLimits(loanLimits, program.productCategory)) {
        read(key, 'limits');
      }
      const pricing = effectivePlanPricing(
        (program.pricing ?? {}) as unknown as PricingConfig,
        src,
        plans,
      );
      for (const key of factsReadByPricing(pricing)) read(key, 'pricing');
      const tenor = effectivePlanTenor((program.tenor ?? {}) as unknown as TenorConfig, src, plans);
      for (const key of factsReadByTenor(tenor)) read(key, 'tenor');
      if (
        tenor.maxVehicleAgeYearsByFact !== undefined ||
        tenor.maxCarAgeAtEndYearsByFact !== undefined
      ) {
        mustAnswer.add(CAR_MODEL_YEAR_FACT_KEY);
        note(CAR_MODEL_YEAR_FACT_KEY, 'tenor');
      }
      const fees = effectivePlanFees((program.fees ?? {}) as unknown as FeesConfig, src, plans);
      for (const key of factsReadByFees(fees)) read(key, 'fees');
      // Feature 013 — the program's own eligibility conditions read these answers.
      for (const key of factsReadByConditions(asProgramConditions(program.conditions))) {
        read(key, 'conditions');
      }
      // v36.4.0 — the program's cases read these answers (asked, never required).
      for (const key of factsReadByCases(asProgramCases(program.cases))) read(key, 'cases');
      // Feature 012 (audit gap G4) — a table the bank set to REFUSE on no match refuses an
      // applicant who left its question blank: `fact_not_answered` is a miss, and the miss is
      // the refusal. So the question is required wherever this programme is quoted, whatever
      // its own requiredness (`car_origin` and friends are platform facts, optional by design).
      // A derived bank axis is never in here: an unanswered one reads the new-to-bank column.
      for (const key of factsRefusingWhenUnanswered({
        programCode: '',
        incomeAssumption: program.incomeAssumption,
        loanLimits,
        pricing,
        tenor,
        fees,
        conditions: program.conditions,
        productCategory: program.productCategory,
      })) {
        if (bankAxisByFactKey(key) === undefined) {
          mustAnswer.add(key);
          note(key, 'refusal');
        }
      }
      // THE I-SCORE TABLE is a reader too (v30.4.0): the factor it picks scales the income
      // before the debt-burden cap. Resolved exactly as the snapshot mapper resolves it — the
      // programme's own table, else its product's — and counted only when some class moves
      // the figure: a table that is 100% everywhere reads the score and changes nothing, and
      // asking a question whose answer changes nothing is the noise this narrowing removes.
      const iScoreTiers = effectiveIScoreTiers(
        asIScoreTiers((program.incomeAssumption as { iScoreTiers?: unknown } | null)?.iScoreTiers),
        productRow === null ? undefined : asIScoreTiers(productRow.iScoreDefaults),
        platformTiers,
      );
      if (
        (iScoreTiers?.tiers.bands ?? []).some((band) => !new Decimal(band.incomeEGP).equals(100))
      ) {
        read(I_SCORE_FACT_KEY, 'iscore');
      }
      for (const key of reads) needed.add(key);
    }

    // The product's own declared asks reach this loan type's applicants only where the product
    // is what is sold here under the name: a no-payslip programme, or nothing yet.
    const productAsksHere =
      productKey !== null &&
      (programs.length === 0 || programs.some((p) => p.programType === 'income_surrogate'));

    const factBoundQuestionCodes: string[] = [];
    const platformQuestionCodes: string[] = [];
    const neededQuestionCodes: string[] = [];
    const programReadQuestionCodes: string[] = [];
    for (const fact of factRows) {
      // A derived bank axis has no registry binding: its question is named by the axis itself.
      const code = fact.boundQuestion?.code ?? bankAxisByFactKey(fact.key)?.questionCode;
      if (code === undefined) continue;
      factBoundQuestionCodes.push(code);
      if (isReservedFactKey(fact.key)) platformQuestionCodes.push(code);
      const askedByThisProduct =
        productAsksHere && fact.askedByProducts.some((ask) => ask.product.key === productKey);
      if (needed.has(fact.key) || mustAnswer.has(fact.key)) programReadQuestionCodes.push(code);
      if (needed.has(fact.key) || askedByThisProduct) neededQuestionCodes.push(code);
    }
    // A derived bank axis a programme reads but the registry has no row for: its question is
    // named by the axis itself, and it has to be NEEDED or a programme's cap table reads an
    // answer nobody was asked for.
    const registryKeys = new Set(factRows.map((f) => f.key));
    for (const key of needed) {
      if (registryKeys.has(key)) continue;
      const axis = bankAxisByFactKey(key);
      if (axis !== undefined) {
        neededQuestionCodes.push(axis.questionCode);
        programReadQuestionCodes.push(axis.questionCode);
      }
    }
    // The three bank axes are fact-bound whether or not the registry holds a row for them: each
    // is served exactly where a programme under the name reads its column, and nowhere else.
    for (const axis of BANK_AXES) {
      if (!factBoundQuestionCodes.includes(axis.questionCode)) {
        factBoundQuestionCodes.push(axis.questionCode);
      }
    }

    // See `NarrowingScope.productOnly`. A linked product and only no-payslip programmes in this
    // loan type — at least one: a name with nothing filed here yet is not product-only.
    const productOnly =
      productRow !== null &&
      programs.length > 0 &&
      programs.every((p) => p.programType === 'income_surrogate');
    // No rule of its own for the requested amount any more (operator, 2026-12-22: the fixed
    // mark is the only rule). It is asked wherever its mark says — `every_name` since migration
    // `20261222090000_amount_and_other_income_on_both` — car included, where the app used to
    // work it out as price minus down payment.

    const mustAnswerQuestionCodes = factRows.flatMap((f) =>
      mustAnswer.has(f.key) && f.boundQuestion !== null ? [f.boundQuestion.code] : [],
    );

    // See `NarrowingScope.incomeProof`. A loan type the name has no programme in yet counts as
    // income-proof: a name created from the admin is payslip-only (v30.8.0), and the fixed
    // question set must already be what its first programme is quoted from.
    const incomeProof =
      programs.length === 0 || programs.some((p) => p.programType === 'income_proof');
    // See `NarrowingScope.incomeSurrogate`: the fixed questions marked `income_surrogate` are
    // served where a no-payslip programme is sold — or nothing yet, under a name a no-payslip
    // product is linked to, which is where `productAsksHere` already serves that product's asks.
    const incomeSurrogate =
      programs.some((p) => p.programType === 'income_surrogate') ||
      (programs.length === 0 && productKey !== null);

    // Fact key → question code, resolved exactly as the two loops above resolve it.
    const codeByFactKey = new Map<string, string>();
    for (const fact of factRows) {
      const code = fact.boundQuestion?.code ?? bankAxisByFactKey(fact.key)?.questionCode;
      if (code !== undefined) codeByFactKey.set(fact.key, code);
    }
    const readers = new Map<string, QuestionReader[]>();
    for (const { program, parts } of readsByProgram) {
      const byCode = new Map<string, Set<QuestionReadPart>>();
      for (const [key, keyParts] of parts) {
        const code = codeByFactKey.get(key) ?? bankAxisByFactKey(key)?.questionCode;
        if (code === undefined) continue;
        const held = byCode.get(code) ?? new Set<QuestionReadPart>();
        for (const part of keyParts) held.add(part);
        byCode.set(code, held);
      }
      for (const [code, codeParts] of byCode) {
        const list = readers.get(code) ?? [];
        list.push({
          programCode: program.programCode,
          programNameEn: program.friendlyName,
          programNameAr: program.friendlyNameAr,
          bankNameEn: program.bank?.nameEnglish ?? program.bankName,
          bankNameAr: program.bank?.nameArabic ?? null,
          parts: [...codeParts],
        });
        readers.set(code, list);
      }
    }
    for (const list of readers.values()) {
      list.sort((a, b) => a.programCode.localeCompare(b.programCode));
    }

    return {
      scope: {
        programNameKey,
        factBoundQuestionCodes,
        platformQuestionCodes,
        neededQuestionCodes,
        programReadQuestionCodes: [...new Set(programReadQuestionCodes)].sort(),
        productOnly,
        incomeProof,
        incomeSurrogate,
        mustAnswerQuestionCodes,
        programCount: programs.length,
        addedQuestionCodes: addedRows.map((row) => row.question.code),
        orderedQuestionCodes: orderRows.map((row) => row.question.code),
      },
      readers,
    };
  }

  async questionLockScopeFor(
    programNameKey: string | null,
    category: LoanCategory,
  ): Promise<QuestionLockScopeWithReaders> {
    const resolved =
      programNameKey === null
        ? null
        : await this.narrowingScopeAndReaders(programNameKey, category);
    if (resolved !== null) {
      const { scope, readers } = resolved;
      return {
        neededQuestionCodes: scope.neededQuestionCodes,
        mustAnswerQuestionCodes: scope.mustAnswerQuestionCodes ?? [],
        incomeProof: scope.incomeProof === true,
        incomeSurrogate: scope.incomeSurrogate === true,
        readers,
      };
    }
    // No name yet (the create flow): a name created from the admin is payslip-only (v30.8.0),
    // so the fixed question set's income-proof and every-program parts already bind it, and
    // nothing else does — not the surrogate-only part.
    return { incomeProof: true, incomeSurrogate: false, readers: new Map() };
  }

  async platformQuestionCodes(): Promise<readonly string[]> {
    const facts = await this.prisma.platformEnumeration.findMany({
      where: { type: FACT_TYPE },
      select: { key: true, boundQuestion: { select: { code: true } } },
    });
    const out = new Set<string>();
    for (const fact of facts) {
      // Resolved exactly as the loop in `narrowingScopeFor` resolves them.
      const code = fact.boundQuestion?.code ?? bankAxisByFactKey(fact.key)?.questionCode;
      if (code !== undefined && isReservedFactKey(fact.key)) out.add(code);
    }
    return [...out].sort();
  }

  async offeredProgramFlows(): Promise<
    readonly { category: LoanCategory; programNameKey: string | null }[]
  > {
    const rows = await this.prisma.bankProgram.groupBy({
      by: ['productCategory', 'programNameKey'],
      where: { active: true },
      orderBy: [{ productCategory: 'asc' }, { programNameKey: 'asc' }],
    });
    // `productCategory` is a free string column; a row outside the four loan types is offered
    // under nothing an applicant can pick, so it is no path to walk.
    return rows.flatMap((row) => {
      const category = asLoanCategory(row.productCategory);
      return category === null ? [] : [{ category, programNameKey: row.programNameKey }];
    });
  }

  async questionAdditions(
    programNameKey: string,
    category: LoanCategory,
  ): Promise<readonly string[]> {
    const rows = await this.prisma.programNameQuestionAddition.findMany({
      where: { category, enumeration: { type: 'program_name', key: programNameKey } },
      select: { questionId: true },
      orderBy: { questionId: 'asc' },
    });
    return rows.map((row) => row.questionId);
  }

  async replaceQuestionAdditions(
    programNameKey: string,
    category: LoanCategory,
    questionIds: readonly string[],
    actorId: string | null,
  ): Promise<{ before: readonly string[] } | null> {
    const ids = [...new Set(questionIds)];
    return this.prisma.$transaction(async (tx) => {
      const name = await tx.platformEnumeration.findUnique({
        where: { idx_platform_enumeration_type_key: { type: 'program_name', key: programNameKey } },
        select: { id: true },
      });
      if (name === null) return null;
      const before = await tx.programNameQuestionAddition.findMany({
        where: { enumerationId: name.id, category },
        select: { questionId: true },
        orderBy: { questionId: 'asc' },
      });
      await tx.programNameQuestionAddition.deleteMany({
        where: { enumerationId: name.id, category },
      });
      if (ids.length > 0) {
        await tx.programNameQuestionAddition.createMany({
          data: ids.map((questionId) => ({
            enumerationId: name.id,
            category,
            questionId,
            createdBy: actorId,
          })),
        });
      }
      return { before: before.map((row) => row.questionId) };
    });
  }

  async questionOrder(programNameKey: string, category: LoanCategory): Promise<readonly string[]> {
    const rows = await this.prisma.programNameQuestionOrder.findMany({
      where: { category, enumeration: { type: 'program_name', key: programNameKey } },
      orderBy: [{ position: 'asc' }, { questionId: 'asc' }],
      select: { questionId: true },
    });
    return rows.map((row) => row.questionId);
  }

  async replaceQuestionOrder(
    programNameKey: string,
    category: LoanCategory,
    questionIds: readonly string[],
    actorId: string | null,
  ): Promise<{ before: readonly string[] } | null> {
    const ids = [...new Set(questionIds)];
    return this.prisma.$transaction(async (tx) => {
      const name = await tx.platformEnumeration.findUnique({
        where: { idx_platform_enumeration_type_key: { type: 'program_name', key: programNameKey } },
        select: { id: true },
      });
      if (name === null) return null;
      const before = await tx.programNameQuestionOrder.findMany({
        where: { enumerationId: name.id, category },
        orderBy: [{ position: 'asc' }, { questionId: 'asc' }],
        select: { questionId: true },
      });
      await tx.programNameQuestionOrder.deleteMany({
        where: { enumerationId: name.id, category },
      });
      if (ids.length > 0) {
        await tx.programNameQuestionOrder.createMany({
          data: ids.map((questionId, position) => ({
            enumerationId: name.id,
            category,
            questionId,
            position,
            createdBy: actorId,
          })),
        });
      }
      return { before: before.map((row) => row.questionId) };
    });
  }

  async askScopedQuestionCodes(): Promise<readonly string[]> {
    const facts = await this.prisma.platformEnumeration.findMany({
      // The same tombstone predicate `narrowingScopeFor` repeats: a detached ask asks nothing.
      where: { type: FACT_TYPE, askedByProducts: { some: { detachedAt: null } } },
      select: { key: true, boundQuestion: { select: { code: true } } },
    });
    const out = new Set<string>();
    for (const fact of facts) {
      const code = fact.boundQuestion?.code ?? bankAxisByFactKey(fact.key)?.questionCode;
      if (code !== undefined) out.add(code);
    }
    for (const axis of BANK_AXES) out.add(axis.questionCode);
    return [...out].sort();
  }

  /**
   * Every catalog program name's income rule, resolved through the surrogate product
   * it links to. Uncached by contract — see the abstract.
   *
   * THE SINGLE SEAM for the product link. All five callers take this finished map and
   * either hand it to `toBankProgramSnapshot` or `.get()` from it, so resolving here
   * leaves the engine, the snapshot mapper and every caller untouched.
   *
   * DEPRECATED names are included on purpose. A program filed under a name that was
   * later deprecated still quotes, and dropping the rule here would take its table away
   * mid-flight — the deprecation is a signal to stop filing NEW programs under it, not
   * an instruction to blank the income of the ones already there.
   *
   * A SWITCHED-OFF PRODUCT is the deliberate exception, and it is the half that changed:
   * turning an archetype off stops the names already linked to it from quoting, because
   * that is what the operator is asking for. It resolves to a WITHHELD marker rather
   * than to an omission — an omission would let a single-fact product quote off the
   * applicant's declared payslip instead (`income-resolver.ts`), which is a figure no
   * bank agreed to. There is no save-time refusal guarding this any more: the retire is
   * allowed, and `SURROGATE_PRODUCT_RETIRED` is what the quote reports.
   */
  async programNameIncomeRules(): Promise<CatalogIncomeRules> {
    const rows = await this.prisma.platformEnumeration.findMany({
      where: { type: { in: ['program_name', 'surrogate_product'] } },
      select: {
        type: true,
        key: true,
        incomeRule: true,
        tenorDefaults: true,
        loanAmountDefaults: true,
        rateDefaults: true,
        planDefaults: true,
        iScoreDefaults: true,
        surrogateProductKey: true,
        active: true,
        deprecatedAt: true,
      },
    });

    // TWO MAPS, keyed separately, and it has to be two. A name and the product it links
    // to deliberately share a key (`compound_owner` is both), because `(type, key)` is
    // the unique and reusing it makes every half-applied state impossible rather than
    // merely unlikely. One map keyed by `row.key` would let whichever row the driver
    // returned last silently win.
    //
    // EVERY product row goes in, including the ones holding no rule: a product that is
    // both off and ruleless must still be found, or it reads as an absent link and the
    // withholding never fires.
    const products = new Map<string, LinkedProduct>();
    for (const row of rows) {
      if (row.type !== 'surrogate_product') continue;
      products.set(row.key, {
        key: row.key,
        active: row.active,
        deprecatedAt: row.deprecatedAt,
        rule: asIncomeRule(row.incomeRule),
        tenorDefaults: asTenorDefaults(row.tenorDefaults),
        planDefaults: asPlanDefaults(row.planDefaults),
        loanAmountDefaults: asLoanAmountDefaults(row.loanAmountDefaults),
        rateDefaults: asRateDefaults(row.rateDefaults),
        iScoreDefaults: asIScoreTiers(row.iScoreDefaults),
      });
    }

    const resolved = new Map<string, CatalogRuleResolution>();
    for (const row of rows) {
      if (row.type !== 'program_name') continue;
      const resolution = effectiveProgramNameRule(
        asIncomeRule(row.incomeRule),
        row.surrogateProductKey === null ? undefined : products.get(row.surrogateProductKey),
      );
      if (resolution !== undefined) resolved.set(row.key, resolution);
    }
    // The shared I-Score table rides on the map, so every program that states none — and
    // whose product states none — quotes against it (`toBankProgramSnapshot`).
    const platformIScoreTiers = await this.platformIScoreTiers();
    // Each product's OWN groups (v36.1.0), handed to every name sold from it.
    const ownByProduct = await this.productParentKeyMaps();
    const productParentKeysByName = new Map<string, Readonly<Record<string, string>>>();
    for (const row of rows) {
      if (row.type !== 'program_name' || row.surrogateProductKey === null) continue;
      const own = ownByProduct.get(row.surrogateProductKey);
      if (own !== undefined) productParentKeysByName.set(row.key, own);
    }
    return Object.assign(
      resolved,
      platformIScoreTiers ? { platformIScoreTiers } : {},
      productParentKeysByName.size > 0 ? { productParentKeysByName } : {},
    );
  }

  /** Every product's own groups: product key → (value key → class key). */
  async productParentKeyMaps(): Promise<Map<string, Record<string, string>>> {
    const rows = await this.prisma.surrogateProductParentKey.findMany({
      select: {
        parentKey: true,
        product: { select: { key: true } },
        value: { select: { key: true } },
      },
    });
    const out = new Map<string, Record<string, string>>();
    for (const row of rows) {
      const map = out.get(row.product.key) ?? {};
      map[row.value.key] = row.parentKey;
      out.set(row.product.key, map);
    }
    return out;
  }

  /** One product's own groups for one value list: value key → class key. */
  async productParentKeys(productKey: string, valueType: string): Promise<Record<string, string>> {
    const rows = await this.prisma.surrogateProductParentKey.findMany({
      where: {
        product: { type: 'surrogate_product', key: productKey },
        value: { type: valueType },
      },
      select: { parentKey: true, value: { select: { key: true } } },
    });
    return Object.fromEntries(rows.map((r) => [r.value.key, r.parentKey]));
  }

  /** Every value one product files under a class of its own — what a copy carries across. */
  async productParentKeyRows(productId: string): Promise<{ valueId: string; parentKey: string }[]> {
    return this.prisma.surrogateProductParentKey.findMany({
      where: { productId },
      select: { valueId: true, parentKey: true },
    });
  }

  /**
   * File values in a class FOR ONE PRODUCT. `parentKey: null` drops the product's own row, so
   * the value goes back to its shared class. One transaction; returns how many rows moved.
   */
  async setProductParentKeys(
    productId: string,
    assignments: readonly { valueId: string; parentKey: string | null }[],
    actorId: string | null,
  ): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      let moved = 0;
      for (const a of assignments) {
        if (a.parentKey === null) {
          moved += (
            await tx.surrogateProductParentKey.deleteMany({
              where: { productId, valueId: a.valueId },
            })
          ).count;
          continue;
        }
        await tx.surrogateProductParentKey.upsert({
          where: { pk_surrogate_product_parent_key: { productId, valueId: a.valueId } },
          create: { productId, valueId: a.valueId, parentKey: a.parentKey, updatedBy: actorId },
          update: { parentKey: a.parentKey, updatedBy: actorId },
        });
        moved += 1;
      }
      return moved;
    });
  }

  /**
   * The SHARED I-Score table (v30.4.0), built from the I-Score classes on Manage values.
   *
   * One band per active class in score order, at the class's income percentage. The ends are
   * opened — the lowest band from 0, the highest with no top — because a tier table must cover
   * every score: a score the bureau never prints reads as the nearest class instead of
   * dropping to 100%. `undefined` when any active class lacks a percentage, has half a range,
   * or two classes start on the same score: a half-configured list must not quote as a policy.
   *
   * The ONE class with no range at all is the bureau's "N/A" — no score given — and becomes
   * the table's `noScorePercent`. A second one is ambiguous and also yields `undefined`.
   */
  async platformIScoreTiers(): Promise<IScoreTiers | undefined> {
    const rows = await this.prisma.platformEnumeration.findMany({
      where: { type: I_SCORE_CLASS_TYPE, active: true },
      select: { rangeFrom: true, rangeTo: true, incomePercent: true },
      orderBy: { rangeFrom: 'asc' },
    });
    if (rows.length === 0) return undefined;
    const classes: Array<{ from: number; percent: string }> = [];
    let noScorePercent: string | undefined;
    for (const row of rows) {
      // `== null`: absent and null are one state throughout.
      if (row.incomePercent == null) return undefined;
      if (row.rangeFrom == null && row.rangeTo == null) {
        if (noScorePercent !== undefined) return undefined;
        noScorePercent = row.incomePercent.toString();
        continue;
      }
      if (row.rangeFrom == null) return undefined;
      const previous = classes[classes.length - 1];
      if (previous !== undefined && row.rangeFrom <= previous.from) return undefined;
      classes.push({ from: row.rangeFrom, percent: row.incomePercent.toString() });
    }
    return {
      bands: classes.map((cls, index) => {
        const next = classes[index + 1];
        return {
          fromInclusive: index === 0 ? '0' : String(cls.from),
          toExclusive: next === undefined ? null : String(next.from),
          incomeEGP: cls.percent,
        };
      }),
      ...(noScorePercent !== undefined ? { noScorePercent } : {}),
    };
  }

  async enumerationParentKeys(): Promise<Readonly<Record<string, string>>> {
    const rows = await this.prisma.platformEnumeration.findMany({
      // ACTIVE only, and `parentKey` non-null: a deprecated value must not go on carrying
      // an applicant to a cap row, and a value filed under nothing has no parent to give —
      // the rule then reports `no_matching_row`, a stated reason, rather than a guess.
      where: { active: true, deprecatedAt: null, parentKey: { not: null } },
      select: { key: true, parentKey: true },
    });
    const map: Record<string, string> = {};
    for (const row of rows) {
      if (row.parentKey !== null) map[row.key] = row.parentKey;
    }
    return map;
  }

  /**
   * The columns an income-rule row is read through, for both types that carry one.
   *
   * One constant rather than two literals: the two reads must project the same shape or
   * the shared response mapper starts seeing a field on one and not the other.
   */
  private static readonly RULE_ROW_SELECT = {
    id: true,
    key: true,
    labelAr: true,
    labelEn: true,
    incomeRule: true,
    templateSpec: true,
    // Read with the rule and not on a follow-up query: every screen that renders a product's
    // grid renders the amounts in it, and the two are one answer to one question.
    capDefaults: true,
    // The starting debt-burden caps, copied into a new bank program's form like the amounts.
    dbrDefaults: true,
    // Read with the rule for the same reason: a product's screen renders the duration it
    // hands its programs on the same step as the figures, and one read answers both.
    tenorDefaults: true,
    loanAmountDefaults: true,
    // Read with them for the same reason: since the bank-program wizard stopped asking for a
    // rate, the product's screen is where the price is stated, on the same step as the size.
    rateDefaults: true,
    // Read with the duration beside it: the product's screen edits the plan tables on the
    // same step, and one read answers both.
    planDefaults: true,
    // Read with them for the same reason: the product's screen states its I-Score tiers on
    // the same step as the debt-burden cap they scale, and one read answers both.
    iScoreDefaults: true,
    valueSources: true,
    surrogateProductKey: true,
    capOnly: true,
    productLoanCategory: true,
  } as const;

  async findProgramName(key: string): Promise<ProgramNameIncomeRuleRow | null> {
    return this.findRuleRow('program_name', key);
  }

  /**
   * A surrogate product's own row. Same shape as a catalog name's, because it is the same
   * columns — which is the point: the archetype and the name that links to it hold the
   * calculation in one place and the migration moves it between them by copying.
   */
  async findSurrogateProduct(key: string): Promise<ProgramNameIncomeRuleRow | null> {
    return this.findRuleRow('surrogate_product', key);
  }

  /** A product's loan type (v36.5.0) — picked when it is made, changed on its Name step. */
  async setSurrogateProductLoanCategory(key: string, category: LoanCategory | null): Promise<void> {
    await this.prisma.platformEnumeration.update({
      where: { idx_platform_enumeration_type_key: { type: 'surrogate_product', key } },
      data: { productLoanCategory: category },
    });
  }

  /** Mark a product cap-only (v33.1.0) — written once, by the lifecycle's cap start. */
  async setSurrogateProductCapOnly(key: string, capOnly: boolean): Promise<void> {
    await this.prisma.platformEnumeration.update({
      where: { idx_platform_enumeration_type_key: { type: 'surrogate_product', key } },
      data: { capOnly },
    });
  }

  private async findRuleRow(
    type: 'program_name' | 'surrogate_product',
    key: string,
  ): Promise<ProgramNameIncomeRuleRow | null> {
    const row = await this.prisma.platformEnumeration.findUnique({
      where: { idx_platform_enumeration_type_key: { type, key } },
      select: PostgresPlatformEnumerationsRepository.RULE_ROW_SELECT,
    });
    return row === null ? null : toProgramNameIncomeRuleRow(row);
  }

  async setProgramNameIncomeRule(
    key: string,
    rule: IncomeAssumptionConfig | null,
    valueSources: Record<string, 'team_estimated'>,
    updatedBy: string,
  ): Promise<ProgramNameIncomeRuleRow> {
    return this.setRuleRow('program_name', key, rule, valueSources, updatedBy);
  }

  /** A surrogate product's calculation — the archetype every linked name quotes off. */
  async setSurrogateProductIncomeRule(
    key: string,
    rule: IncomeAssumptionConfig | null,
    valueSources: Record<string, 'team_estimated'>,
    updatedBy: string,
    template?: ProductTemplate | null,
  ): Promise<ProgramNameIncomeRuleRow> {
    return this.setRuleRow('surrogate_product', key, rule, valueSources, updatedBy, template);
  }

  /**
   * A surrogate product's default cap amounts — the figures every new program under it
   * starts from.
   *
   * `Prisma.DbNull` for the cleared state, exactly as `incomeRule` and `templateSpec` use
   * it: `JsonNull` would store the JSON literal `null`, which reads back as a present-but-
   * empty set and would make "states no amounts" answerable two different ways depending on
   * which write last touched the column.
   */
  async setSurrogateProductCapDefaults(
    key: string,
    rows: MaxLoanByFactRow[] | null,
    updatedBy: string,
  ): Promise<ProgramNameIncomeRuleRow> {
    const row = await this.prisma.platformEnumeration.update({
      where: { idx_platform_enumeration_type_key: { type: 'surrogate_product', key } },
      data: {
        capDefaults: rows === null ? Prisma.DbNull : ({ rows } as unknown as Prisma.InputJsonValue),
        updatedBy,
      },
      select: PostgresPlatformEnumerationsRepository.RULE_ROW_SELECT,
    });
    return toProgramNameIncomeRuleRow(row);
  }

  /**
   * A surrogate product's starting debt-burden caps. `Prisma.DbNull` for the cleared state,
   * for the reason the cap defaults above give: `JsonNull` would read back as a present-but-
   * empty statement.
   */
  async setSurrogateProductDbrDefaults(
    key: string,
    dbr: DbrDefaults | null,
    updatedBy: string,
  ): Promise<ProgramNameIncomeRuleRow> {
    const row = await this.prisma.platformEnumeration.update({
      where: { idx_platform_enumeration_type_key: { type: 'surrogate_product', key } },
      data: {
        dbrDefaults:
          dbr === null ? Prisma.DbNull : ({ ...dbr } as unknown as Prisma.InputJsonValue),
        updatedBy,
      },
      select: PostgresPlatformEnumerationsRepository.RULE_ROW_SELECT,
    });
    return toProgramNameIncomeRuleRow(row);
  }

  /** A program name's own debt-burden caps (v37.8.0); `Prisma.DbNull` clears, as above. */
  async setProgramNameDbrDefaults(
    key: string,
    dbr: DbrDefaults | null,
    updatedBy: string,
  ): Promise<ProgramNameIncomeRuleRow> {
    const row = await this.prisma.platformEnumeration.update({
      where: { idx_platform_enumeration_type_key: { type: 'program_name', key } },
      data: {
        dbrDefaults:
          dbr === null ? Prisma.DbNull : ({ ...dbr } as unknown as Prisma.InputJsonValue),
        updatedBy,
      },
      select: PostgresPlatformEnumerationsRepository.RULE_ROW_SELECT,
    });
    return toProgramNameIncomeRuleRow(row);
  }

  /**
   * A surrogate product's default loan duration — the months every program under it falls
   * back to.
   *
   * `Prisma.DbNull` for the cleared state, like every other nullable JSON column here:
   * `JsonNull` would store the JSON literal `null`, which reads back as present-but-empty
   * and would give "states no duration" two spellings.
   */
  /**
   * A surrogate product's default PLAN tables. `Prisma.DbNull` for the cleared state, for the
   * reason the duration setter below gives: `JsonNull` would store the JSON literal `null`
   * and give "states no plans" two spellings.
   */
  async setSurrogateProductPlanDefaults(
    key: string,
    plans: PlanDefaults | null,
    updatedBy: string,
  ): Promise<ProgramNameIncomeRuleRow> {
    const row = await this.prisma.platformEnumeration.update({
      where: { idx_platform_enumeration_type_key: { type: 'surrogate_product', key } },
      data: {
        planDefaults: plans === null ? Prisma.DbNull : (plans as unknown as Prisma.InputJsonValue),
        updatedBy,
      },
      select: PostgresPlatformEnumerationsRepository.RULE_ROW_SELECT,
    });
    return toProgramNameIncomeRuleRow(row);
  }

  async setSurrogateProductTenorDefaults(
    key: string,
    tenor: TenorDefaults | null,
    updatedBy: string,
  ): Promise<ProgramNameIncomeRuleRow> {
    const row = await this.prisma.platformEnumeration.update({
      where: { idx_platform_enumeration_type_key: { type: 'surrogate_product', key } },
      data: {
        tenorDefaults:
          tenor === null ? Prisma.DbNull : ({ ...tenor } as unknown as Prisma.InputJsonValue),
        updatedBy,
      },
      select: PostgresPlatformEnumerationsRepository.RULE_ROW_SELECT,
    });
    return toProgramNameIncomeRuleRow(row);
  }

  /**
   * The programs reading this product's duration, found the same two hops
   * `programFigureKeysUnderProduct` walks: `programNameKey` is not an FK, so the names are
   * read first and the programs with one `IN`.
   *
   * "Reading it" is "states neither month". A half-stated pair counts as STATED and is not
   * listed — it is refused by its own save and is a different problem from this one.
   */
  async setSurrogateProductLoanAmountDefaults(
    key: string,
    loanAmounts: LoanAmountDefaults | null,
    updatedBy: string,
  ): Promise<ProgramNameIncomeRuleRow> {
    const row = await this.prisma.platformEnumeration.update({
      where: { idx_platform_enumeration_type_key: { type: 'surrogate_product', key } },
      data: {
        loanAmountDefaults:
          loanAmounts === null
            ? Prisma.DbNull
            : ({ ...loanAmounts } as unknown as Prisma.InputJsonValue),
        updatedBy,
      },
      select: PostgresPlatformEnumerationsRepository.RULE_ROW_SELECT,
    });
    return toProgramNameIncomeRuleRow(row);
  }

  /**
   * The programs reading this product's loan size, found exactly as `programsInheritingTenor`
   * below finds the ones reading its duration, and with the same reading of "reading it":
   * states NEITHER amount. A half-stated pair counts as stated and is a different problem.
   */
  async setSurrogateProductIScoreDefaults(
    key: string,
    tiers: IScoreTiers | null,
    updatedBy: string,
  ): Promise<ProgramNameIncomeRuleRow> {
    const row = await this.prisma.platformEnumeration.update({
      where: { idx_platform_enumeration_type_key: { type: 'surrogate_product', key } },
      data: {
        iScoreDefaults:
          tiers === null ? Prisma.DbNull : ({ ...tiers } as unknown as Prisma.InputJsonValue),
        updatedBy,
      },
      select: PostgresPlatformEnumerationsRepository.RULE_ROW_SELECT,
    });
    return toProgramNameIncomeRuleRow(row);
  }

  /**
   * The programs reading this product's tiers, found the same two hops the duration and the
   * loan size are: `programNameKey` is not an FK, so the names are read first and the
   * programs with one `IN`.
   *
   * "Reading them" is "states no table of its own", which `statesOwnTiers` decides through
   * the SAME reader the quote path uses — an empty `{ bands: [] }` counts as unstated there
   * and must count as unstated here, or the reach line would omit a program the change moves.
   */
  async programsInheritingIScoreTiers(productKey: string): Promise<string[]> {
    const names = await this.prisma.platformEnumeration.findMany({
      where: { type: 'program_name', surrogateProductKey: productKey },
      select: { key: true },
    });
    if (names.length === 0) return [];
    const rows = await this.prisma.bankProgram.findMany({
      where: { programNameKey: { in: names.map((n) => n.key) } },
      select: { programCode: true, incomeAssumption: true },
      orderBy: { programCode: 'asc' },
    });
    return rows
      .filter(
        (row) =>
          !statesOwnTiers(
            asIScoreTiers((row.incomeAssumption as { iScoreTiers?: unknown } | null)?.iScoreTiers),
          ),
      )
      .map((row) => row.programCode);
  }

  async programsInheritingLoanAmounts(productKey: string): Promise<string[]> {
    const names = await this.prisma.platformEnumeration.findMany({
      where: { type: 'program_name', surrogateProductKey: productKey },
      select: { key: true },
    });
    if (names.length === 0) return [];
    const rows = await this.prisma.bankProgram.findMany({
      where: { programNameKey: { in: names.map((n) => n.key) } },
      select: { programCode: true, loanLimits: true },
      orderBy: { programCode: 'asc' },
    });
    return rows
      .filter(
        (row) => !statesOwnLoanAmounts(row.loanLimits as unknown as StoredLoanLimits | undefined),
      )
      .map((row) => row.programCode);
  }

  async setSurrogateProductRateDefaults(
    key: string,
    rate: RateDefaults | null,
    updatedBy: string,
  ): Promise<ProgramNameIncomeRuleRow> {
    const row = await this.prisma.platformEnumeration.update({
      where: { idx_platform_enumeration_type_key: { type: 'surrogate_product', key } },
      data: {
        rateDefaults:
          rate === null ? Prisma.DbNull : ({ ...rate } as unknown as Prisma.InputJsonValue),
        updatedBy,
      },
      select: PostgresPlatformEnumerationsRepository.RULE_ROW_SELECT,
    });
    return toProgramNameIncomeRuleRow(row);
  }

  /**
   * The programs reading this product's rate, found the same two hops the duration and the
   * loan size are: `programNameKey` is not an FK, so the names are read first and the
   * programs with one `IN`.
   *
   * "Reading it" is "states no price of its own", decided by `statesOwnRate` — the SAME
   * reader the quote path uses, so a program the clear would silence cannot be missed here.
   */
  async programsInheritingRate(productKey: string): Promise<string[]> {
    const names = await this.prisma.platformEnumeration.findMany({
      where: { type: 'program_name', surrogateProductKey: productKey },
      select: { key: true },
    });
    if (names.length === 0) return [];
    const rows = await this.prisma.bankProgram.findMany({
      where: { programNameKey: { in: names.map((n) => n.key) } },
      select: { programCode: true, pricing: true },
      orderBy: { programCode: 'asc' },
    });
    return rows
      .filter((row) => !statesOwnRate(row.pricing as unknown as StoredPricing | undefined))
      .map((row) => row.programCode);
  }

  async programsInheritingTenor(productKey: string): Promise<string[]> {
    const names = await this.prisma.platformEnumeration.findMany({
      where: { type: 'program_name', surrogateProductKey: productKey },
      select: { key: true },
    });
    if (names.length === 0) return [];
    const rows = await this.prisma.bankProgram.findMany({
      where: { programNameKey: { in: names.map((n) => n.key) } },
      select: { programCode: true, tenor: true },
      orderBy: { programCode: 'asc' },
    });
    return rows
      .filter((row) => !statesOwnTenor(row.tenor as unknown as StoredTenor | undefined))
      .map((row) => row.programCode);
  }

  /**
   * The boxes each bank program under this product has typed a figure into.
   *
   * `programNameKey` is not an FK, so the two hops are two reads rather than a join. The
   * name list is small (a product is read by a handful of names) and this runs only on a
   * save, so one `IN` is enough.
   */
  async programFigureKeysUnderProduct(
    productKey: string,
  ): Promise<Array<{ programCode: string; keys: string[] }>> {
    const names = await this.prisma.platformEnumeration.findMany({
      where: { type: 'program_name', surrogateProductKey: productKey },
      select: { key: true },
    });
    if (names.length === 0) return [];

    const programs = await this.prisma.bankProgram.findMany({
      where: {
        programNameKey: { in: names.map((n) => n.key) },
        programType: BankProgramType.income_surrogate,
      },
      select: { programCode: true, incomeAssumption: true },
      orderBy: { programCode: 'asc' },
    });

    return programs.map((program) => {
      const config = program.incomeAssumption as unknown as IncomeAssumptionConfig;
      const params = config?.stepParams ?? {};
      return {
        programCode: program.programCode,
        // Only boxes that HOLD something. An empty params entry is a box nobody filled in,
        // and refusing an edit over one would block the operator on nothing.
        keys: Object.entries(params)
          .filter(([, figures]) => holdsAFigure(figures))
          .map(([key]) => key),
      };
    });
  }

  private async setRuleRow(
    type: 'program_name' | 'surrogate_product',
    key: string,
    rule: IncomeAssumptionConfig | null,
    valueSources: Record<string, 'team_estimated'>,
    updatedBy: string,
    template?: ProductTemplate | null,
  ): Promise<ProgramNameIncomeRuleRow> {
    const row = await this.prisma.platformEnumeration.update({
      where: { idx_platform_enumeration_type_key: { type, key } },
      data: {
        // `Prisma.DbNull` writes SQL NULL — "nobody has decided". `Prisma.JsonNull`
        // would write the JSON literal `null`, which reads back as a present-but-null
        // rule and would make `programNameIncomeRules` filter it out for a different
        // reason each time the column is touched.
        incomeRule: rule === null ? Prisma.DbNull : (rule as unknown as Prisma.InputJsonValue),
        // ABSENT means "not touching the form", which is what a figures-only write is. The
        // two present spellings are `null` (there is no form — this was authored by hand)
        // and the form itself. `Prisma.DbNull` for the same reason `incomeRule` uses it:
        // `JsonNull` would store the literal `null`, which reads back as a present-but-empty
        // form and would make the screen offer to edit one that does not exist.
        ...(template === undefined
          ? {}
          : {
              templateSpec:
                template === null ? Prisma.DbNull : (template as unknown as Prisma.InputJsonValue),
            }),
        valueSources: valueSources as Prisma.InputJsonValue,
        updatedBy,
      },
      select: PostgresPlatformEnumerationsRepository.RULE_ROW_SELECT,
    });
    return toProgramNameIncomeRuleRow(row);
  }

  /**
   * Every surrogate product, for the picker and the product list.
   *
   * INACTIVE ones included, flagged rather than filtered: a name already linked to a
   * retired product must still render as linked to something, or its screen says the
   * calculation came from nowhere. Callers that are offering a CHOICE filter to active.
   */
  async listSurrogateProducts(): Promise<SurrogateProductListRow[]> {
    // `incomeRule` rides along, and `usedBy` comes from ONE grouped read of the link column
    // rather than a query per product: the list page renders every product with the proof it
    // reads and the names that sell it, and asking per row made that 2N+1 round trips.
    const [rows, links] = await Promise.all([
      this.prisma.platformEnumeration.findMany({
        where: { type: 'surrogate_product' },
        orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }],
        select: {
          key: true,
          labelAr: true,
          labelEn: true,
          active: true,
          sortOrder: true,
          incomeRule: true,
          templateSpec: true,
          capOnly: true,
          productLoanCategory: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.platformEnumeration.findMany({
        where: { type: 'program_name', surrogateProductKey: { not: null } },
        orderBy: { key: 'asc' },
        select: { key: true, surrogateProductKey: true },
      }),
    ]);

    const usedBy = new Map<string, string[]>();
    for (const l of links) {
      if (l.surrogateProductKey === null) continue;
      const list = usedBy.get(l.surrogateProductKey);
      if (list) list.push(l.key);
      else usedBy.set(l.surrogateProductKey, [l.key]);
    }

    return rows.map((r) => ({
      key: r.key,
      labelAr: r.labelAr,
      labelEn: r.labelEn,
      active: r.active,
      sortOrder: r.sortOrder,
      incomeRule: asIncomeRule(r.incomeRule) ?? null,
      templateSpec: asProductTemplate(r.templateSpec),
      usedBy: usedBy.get(r.key) ?? [],
      capOnly: r.capOnly,
      productLoanCategory: r.productLoanCategory ?? null,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));
  }

  async programsUnderName(key: string): Promise<ProgramUnderName[]> {
    const rows = await this.prisma.bankProgram.findMany({
      where: { programNameKey: key, programType: BankProgramType.income_surrogate },
      select: {
        programCode: true,
        friendlyName: true,
        friendlyNameAr: true,
        incomeAssumption: true,
        tenor: true,
        loanLimits: true,
        pricing: true,
        plansSource: true,
        // The bank's own row, because `bank_program` stores only `bankId`. One extra join
        // on a list that is at most a handful of programmes per name.
        bank: { select: { nameEnglish: true, nameArabic: true } },
        // The relation is the source of truth and it is NULLABLE — 17 of 28 programs on this
        // database carry no `bankId` — so the deprecated denormalised column is read as the
        // fallback rather than the row reporting no bank at all. It holds one string with no
        // Arabic, which is why only the English side falls back to it.
        bankName: true,
      },
      orderBy: { programCode: 'asc' },
    });
    return rows.map((row) => {
      const config = row.incomeAssumption as unknown as IncomeAssumptionConfig;
      return {
        programCode: row.programCode,
        friendlyName: row.friendlyName,
        friendlyNameAr: row.friendlyNameAr,
        bankNameEn: row.bank?.nameEnglish ?? row.bankName ?? null,
        bankNameAr: row.bank?.nameArabic ?? null,
        // Normalized, because the stored blob may be legacy and the caller compares
        // this against a canonical strategy. An un-normalized read would report a
        // legacy program as reading something the catalog never states.
        strategy: normalizeIncomeAssumption(config).strategy,
        ownAmounts: !inheritsCatalogAmounts(config),
        ownTenor: statesOwnTenor(row.tenor as unknown as StoredTenor | undefined),
        ownLoanAmounts: statesOwnLoanAmounts(
          row.loanLimits as unknown as StoredLoanLimits | undefined,
        ),
        // Whose PRICE. Read through the SAME reader the quote path uses, so the product
        // screen's reader count and the engine cannot disagree about which figure counts as
        // stated — a program marked variable is judged on its effective rate, not its base.
        ownRate: statesOwnRate(row.pricing as unknown as StoredPricing | undefined),
        followsPlans: inheritsProductPlans(row.plansSource),
        // A FOURTH axis, and the newest: whose bureau-score tiers. Read through the SAME
        // reader the quote path uses, so an empty `{ bands: [] }` counts as unstated here
        // exactly as it does there — otherwise the product screen's reader count would omit
        // a program its own change moves.
        ownIScoreTiers: statesOwnTiers(
          asIScoreTiers((row.incomeAssumption as { iScoreTiers?: unknown } | null)?.iScoreTiers),
        ),
      };
    });
  }

  async programNameLabels(
    keys: readonly string[],
  ): Promise<Map<string, { labelEn: string; labelAr: string }>> {
    // An empty set would compile to `key IN ()`, so it is answered without a round trip.
    if (keys.length === 0) return new Map();
    const rows = await this.prisma.platformEnumeration.findMany({
      where: { type: 'program_name', key: { in: [...keys] } },
      select: { key: true, labelEn: true, labelAr: true },
    });
    return new Map(rows.map((r) => [r.key, { labelEn: r.labelEn, labelAr: r.labelAr }]));
  }

  /**
   * Point a fact at a question, or unbind it (`null`).
   *
   * Takes the question CODE — what the operator picked and what every other surface
   * speaks — and resolves it here, so no caller has to hold a question id. An unknown
   * code is a validation failure the SERVICE raises with a typed error; returning
   * `null` here would let a typo silently unbind a live fact.
   */
  async setBoundQuestion(
    id: string,
    questionCode: string | null,
    updatedBy: string,
  ): Promise<EnumerationRow> {
    let boundQuestionId: string | null = null;
    if (questionCode !== null) {
      const question = await this.prisma.question.findUnique({
        where: { code: questionCode },
        select: { id: true },
      });
      if (!question) throw new Error(`question '${questionCode}' does not exist`);
      boundQuestionId = question.id;
    }
    const row = await this.prisma.platformEnumeration.update({
      where: { id },
      data: { boundQuestionId, updatedBy },
    });
    return toEnumerationRow(row);
  }

  /**
   * A question's ACTIVE option codes, in display order — the keys a fact's key table
   * may carry.
   *
   * Inactive options are excluded: an option that has left the questionnaire can no
   * longer be answered, so a table row keyed by it is dead weight the save should
   * refuse, exactly as `isActiveMember` refuses a retired enumeration key.
   */
  async questionOptionCodes(questionCode: string): Promise<string[]> {
    const rows = await this.prisma.questionOption.findMany({
      where: { question: { code: questionCode }, isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { code: 'asc' }],
      select: { code: true },
    });
    return rows.map((r) => r.code);
  }

  /**
   * Every fact's bound question, keyed by enumeration id — what the admin list needs
   * to render a fact row.
   *
   * One query for the page, like `categoryAssignments`, not
   * one per row. Includes INACTIVE facts and inactive questions: this is the screen
   * where a broken binding gets fixed, so filtering either out would hide exactly the
   * rows the operator came for.
   */
  async boundQuestions(filter?: { type?: string }): Promise<Map<string, BoundQuestion>> {
    const rows = await this.prisma.platformEnumeration.findMany({
      where: {
        ...(filter?.type ? { type: filter.type } : { type: FACT_TYPE }),
        boundQuestionId: { not: null },
      },
      select: { id: true, boundQuestion: { select: BOUND_QUESTION_SELECT } },
    });
    const out = new Map<string, BoundQuestion>();
    for (const row of rows) {
      const q = row.boundQuestion;
      // A bound question of an unbindable type is reported as UNBOUND rather than
      // rendered: the fact is equally unpriceable either way, and the engine's registry
      // read drops it for the same reason.
      if (!q || !isBindableQuestionType(q.type)) continue;
      out.set(row.id, {
        id: q.id,
        code: q.code,
        type: q.type,
        labelAr: q.questionAr,
        labelEn: q.questionEn,
        active: q.isActive,
        options: q.options,
      });
    }
    return out;
  }

  /** One question by code, as the fact-binding validation needs to judge it. */
  async findBindableQuestion(code: string): Promise<{
    id: string;
    code: string;
    type: string;
    isActive: boolean;
    fixedServedOn: string | null;
  } | null> {
    // The `id` is carried for `linkMirrorQuestion`: `EnumerationTypeDef.mirrorQuestionId` is
    // a foreign key, and the code is what every other reader speaks.
    return this.prisma.question.findUnique({
      where: { code },
      select: { id: true, code: true, type: true, isActive: true, fixedServedOn: true },
    });
  }

  /**
   * Loan categories a member may be offered under, by catalog KEY (which is what
   * `bank_program.programNameKey` stores). Empty = parked.
   *
   * Deliberately NOT served from the member cache above: this backs a hard
   * write-time rejection, and one indexed point read per program save is not a
   * budget worth defending against a 60s window of wrong answers.
   */
  async memberCategories(type: string, key: string): Promise<LoanCategory[]> {
    const rows = await this.prisma.platformEnumerationLoanCategory.findMany({
      where: { enumeration: { type, key } },
      select: { category: true },
    });
    return sortCategories(rows.map((r) => r.category));
  }

  invalidateCache(type?: string): void {
    if (type) this.cache.delete(type);
    else this.cache.clear();
  }

  // ---- The KIND registry -------------------------------------------------

  async typeDefinitions(): Promise<EnumerationTypeDefinitions> {
    const now = Date.now();
    const cached = this.typeDefCache;
    if (cached && cached.expiresAt > now) return cached.defs;

    const rows = await this.prisma.enumerationTypeDef.findMany({
      orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }],
    });
    const defs = new Map<string, EnumerationTypeDefinition>();
    for (const row of rows) defs.set(row.key, toTypeDefinition(row));
    this.typeDefCache = { defs, expiresAt: now + TYPE_DEF_TTL_MS };
    return defs;
  }

  /**
   * Dropped on EVERY kind write, never per key: `parentTypeKey` is a relation between two
   * kinds, so a single edit changes what `childTypesOf` answers for the OTHER one too.
   */
  private invalidateTypeDefinitions(): void {
    this.typeDefCache = null;
  }

  async insertTypeDefinition(
    input: Omit<EnumerationTypeDefinition, 'active'> & { active?: boolean },
  ): Promise<EnumerationTypeDefinition> {
    const row = await this.prisma.enumerationTypeDef.create({
      data: {
        key: input.key,
        labelAr: input.labelAr,
        labelEn: input.labelEn,
        descriptionAr: input.descriptionAr,
        descriptionEn: input.descriptionEn,
        icon: input.icon,
        exampleAr: input.exampleAr,
        exampleEn: input.exampleEn,
        parentTypeKey: input.parentTypeKey,
        fallbackParentKey: input.fallbackParentKey,
        deletable: input.deletable,
        onValuesRail: input.onValuesRail,
        // Never settable from a request: it means "a code path reads this type by name",
        // which is a fact about the codebase, not a property an operator may claim.
        systemOnly: false,
        active: input.active ?? true,
        sortOrder: input.sortOrder,
        surrogateProductKey: input.surrogateProductKey,
        mirrorQuestionId: input.mirrorQuestionId,
      },
    });
    this.invalidateTypeDefinitions();
    return toTypeDefinition(row);
  }

  async updateTypeDefinition(
    key: string,
    patch: Partial<Omit<EnumerationTypeDefinition, 'key'>>,
  ): Promise<EnumerationTypeDefinition | null> {
    const existing = await this.prisma.enumerationTypeDef.findUnique({ where: { key } });
    if (!existing) return null;

    const row = await this.prisma.enumerationTypeDef.update({
      where: { key },
      data: {
        ...(patch.labelAr !== undefined ? { labelAr: patch.labelAr } : {}),
        ...(patch.labelEn !== undefined ? { labelEn: patch.labelEn } : {}),
        ...(patch.descriptionAr !== undefined ? { descriptionAr: patch.descriptionAr } : {}),
        ...(patch.descriptionEn !== undefined ? { descriptionEn: patch.descriptionEn } : {}),
        ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
        ...(patch.exampleAr !== undefined ? { exampleAr: patch.exampleAr } : {}),
        ...(patch.exampleEn !== undefined ? { exampleEn: patch.exampleEn } : {}),
        ...(patch.parentTypeKey !== undefined ? { parentTypeKey: patch.parentTypeKey } : {}),
        ...(patch.fallbackParentKey !== undefined
          ? { fallbackParentKey: patch.fallbackParentKey }
          : {}),
        ...(patch.deletable !== undefined ? { deletable: patch.deletable } : {}),
        ...(patch.onValuesRail !== undefined ? { onValuesRail: patch.onValuesRail } : {}),
        ...(patch.active !== undefined ? { active: patch.active } : {}),
        ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
        ...(patch.surrogateProductKey !== undefined
          ? { surrogateProductKey: patch.surrogateProductKey }
          : {}),
        ...(patch.mirrorQuestionId !== undefined
          ? { mirrorQuestionId: patch.mirrorQuestionId }
          : {}),
      },
    });
    this.invalidateTypeDefinitions();
    return toTypeDefinition(row);
  }

  async deleteTypeDefinition(key: string): Promise<void> {
    await this.prisma.enumerationTypeDef.delete({ where: { key } });
    this.invalidateTypeDefinitions();
  }

  async countRowsOfType(type: string): Promise<number> {
    return this.prisma.platformEnumeration.count({ where: { type } });
  }

  // ---- Admin CRUD --------------------------------------------------------
  // Admin-side read/write methods. Cache is invalidated by the caller after
  // a successful mutation so the read-cache cannot serve stale rows.

  async findAllOrdered(filter?: { type?: string }): Promise<EnumerationRow[]> {
    const rows = await this.prisma.platformEnumeration.findMany({
      where: filter?.type ? { type: filter.type } : undefined,
      orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { key: 'asc' }],
    });
    return rows.map(toEnumerationRow);
  }

  /**
   * How many bank programs (and distinct banks) each `program_name` archetype is
   * currently used by — the number that tells an operator whether a catalog
   * entry is load-bearing before they deprecate it.
   *
   * The `bank_program` read lives here rather than in `BankProgramRepository`
   * because bank-programs already depends on this module; importing back would
   * close a cycle. Still a repository, so Principle X holds.
   */
  async countProgramNameUsage(): Promise<Map<string, ProgramNameUsage>> {
    const rows = await this.prisma.bankProgram.findMany({
      where: { programNameKey: { not: null } },
      select: {
        programNameKey: true,
        bankId: true,
        programType: true,
        productCategory: true,
        incomeAssumption: true,
      },
    });
    const acc = new Map<
      string,
      {
        programs: number;
        banks: Set<string>;
        noPayslip: number;
        withoutTable: number;
        byCategory: Partial<Record<LoanCategory, IncomeBasisCount>>;
      }
    >();
    for (const r of rows) {
      const key = r.programNameKey;
      if (!key) continue;
      const entry = acc.get(key) ?? {
        programs: 0,
        banks: new Set<string>(),
        noPayslip: 0,
        withoutTable: 0,
        byCategory: {},
      };
      entry.programs += 1;
      if (r.bankId) entry.banks.add(r.bankId);
      // The per-category split the catalog name's tabs render. Keyed off the same
      // `programType` as the totals below, in the same pass, so the tab and the board
      // can never disagree about one program.
      const category = asLoanCategory(r.productCategory);
      if (category) {
        const cell = entry.byCategory[category] ?? { payslip: 0, noPayslip: 0 };
        if (r.programType === BankProgramType.income_surrogate) cell.noPayslip += 1;
        else cell.payslip += 1;
        entry.byCategory[category] = cell;
      }
      // The PROGRAM's own type, not its loan category (v16.0.0). This used to gate on
      // the no-payslip CATEGORY, so dropping that category would have made the number
      // read 0 for every name and killed the one warning an operator acts on — while
      // the three live `personal` + `income_surrogate` programs stayed unconfigured.
      if (r.programType === BankProgramType.income_surrogate) {
        entry.noPayslip += 1;
        // "No table" is a contradiction INSIDE one program: its rule says the income is
        // worked out from a fact about the applicant, and the table that does the working
        // out is empty. Such a program quotes nothing, to every applicant, in silence.
        //
        // Read off the program alone. It used to also require the catalog NAME to be
        // ticked for a fact — a second, hand-maintained claim that no quote, publish
        // check or save validation ever read, and the ticks are gone with it.
        //
        // `strategy: 'declared'` is deliberately NOT counted: on a surrogate program it
        // is a legitimate configuration that business and professional programs carry on
        // purpose (the type marks the lane; the applicant's stated salary is the figure).
        // Flagging those would put correctly-configured programs on a warning list an
        // operator has no way to clear.
        if (readsAFactWithNoTable(r.incomeAssumption)) entry.withoutTable += 1;
      }
      acc.set(key, entry);
    }
    return new Map(
      [...acc].map(([key, v]) => [
        key,
        {
          programs: v.programs,
          banks: v.banks.size,
          noPayslipPrograms: v.noPayslip,
          noPayslipProgramsWithoutTable: v.withoutTable,
          byCategory: v.byCategory,
        },
      ]),
    );
  }

  /**
   * Every KIND, with how many values it holds.
   *
   * DEFINITION-DRIVEN, not `GROUP BY`-driven, and that is the load-bearing change: a kind an
   * operator has just created holds no values yet, and a list built from the values would not
   * contain it — so the rail would have no tile to add the first value under, and the new kind
   * would look like it had failed to save. A type with rows but no definition is still listed,
   * with `definition: null`, so an orphan is visible rather than hidden.
   *
   * Three grouped reads instead of the previous 2N+1 serial ones.
   */
  async listTypeStats(): Promise<EnumerationTypeStats[]> {
    const [defs, totals, actives, deprecateds] = await Promise.all([
      this.typeDefinitions(),
      this.prisma.platformEnumeration.groupBy({ by: ['type'], _count: { _all: true } }),
      this.prisma.platformEnumeration.groupBy({
        by: ['type'],
        _count: { _all: true },
        where: { active: true, deprecatedAt: null },
      }),
      this.prisma.platformEnumeration.groupBy({
        by: ['type'],
        _count: { _all: true },
        where: { deprecatedAt: { not: null } },
      }),
    ]);

    const countOf = (
      rows: Array<{ type: string; _count: { _all: number } }>,
    ): Map<string, number> => new Map(rows.map((r) => [r.type, r._count._all]));
    const totalBy = countOf(totals);
    const activeBy = countOf(actives);
    const deprecatedBy = countOf(deprecateds);

    // Definitions first, in their own order; then any type carrying rows that has none.
    const seen = new Set<string>();
    const out: EnumerationTypeStats[] = [];
    for (const def of defs.values()) {
      seen.add(def.key);
      out.push({
        type: def.key,
        total: totalBy.get(def.key) ?? 0,
        active: activeBy.get(def.key) ?? 0,
        deprecated: deprecatedBy.get(def.key) ?? 0,
        deletable: def.deletable,
        definition: def,
      });
    }
    for (const type of [...totalBy.keys()].sort()) {
      if (seen.has(type)) continue;
      out.push({
        type,
        total: totalBy.get(type) ?? 0,
        active: activeBy.get(type) ?? 0,
        deprecated: deprecatedBy.get(type) ?? 0,
        deletable: false,
        definition: null,
      });
    }
    return out;
  }

  async findByTypeAndKey(type: string, key: string): Promise<EnumerationRow | null> {
    const row = await this.prisma.platformEnumeration.findUnique({
      where: { idx_platform_enumeration_type_key: { type, key } },
    });
    return row ? toEnumerationRow(row) : null;
  }

  async findById(id: string): Promise<EnumerationRow | null> {
    const row = await this.prisma.platformEnumeration.findUnique({ where: { id } });
    return row ? toEnumerationRow(row) : null;
  }

  async insert(input: CreateEnumerationInput): Promise<EnumerationRow> {
    const row = await this.prisma.platformEnumeration.create({
      data: {
        type: input.type,
        key: input.key,
        labelAr: input.labelAr,
        labelEn: input.labelEn,
        parentKey: input.parentKey ?? null,
        surrogateProductKey: input.surrogateProductKey ?? null,
        sortOrder: input.sortOrder ?? 0,
        rangeFrom: input.rangeFrom ?? null,
        rangeTo: input.rangeTo ?? null,
        incomePercent: input.incomePercent ?? null,
        active: true,
        systemOnly: false,
        createdBy: input.createdBy,
        updatedBy: input.createdBy,
        // Written with the row, not after it: an entry that exists with no
        // assignment — even for one round-trip — is offerable nowhere, and the
        // whole point of the caller's default is that it can never happen.
        // The basis rides on the same assignment row, written with it: a name that
        // exists for even one round-trip with no basis would read on the catalog as
        // one nobody has decided anything about.
        loanCategories: input.categories?.length
          ? {
              createMany: {
                data: input.categories.map((category) => ({
                  category,
                  ...flagsOfBases(input.incomeBases ?? ['payslip']),
                })),
              },
            }
          : undefined,
      },
    });
    for (const category of input.categories ?? [])
      await tickLoanTypeQuestions(this.prisma, [row.id], category);
    return toEnumerationRow(row);
  }

  /**
   * The highest `sortOrder` any value of this type carries, or `null` for an empty list.
   *
   * Read so a bulk insert can APPEND rather than start at zero. Appending is what keeps a
   * second paste from renumbering the first: the mirrored question's `displayOrder` is a
   * dense index over `[sortOrder asc, key asc]`, so rows that sort LAST produce an empty
   * update set instead of touching every option after the insertion point.
   */
  async maxSortOrder(type: string): Promise<number | null> {
    const row = await this.prisma.platformEnumeration.aggregate({
      where: { type },
      _max: { sortOrder: true },
    });
    return row._max.sortOrder;
  }

  /**
   * Insert many values of ONE type in one statement.
   *
   * Beside `insert` and deliberately NOT on the abstract, like `findAllOrdered` and
   * `setCategoriesBulk`: the abstract is the consumer-facing READ contract and no consumer
   * bulk-writes. The admin service injects this concrete class, so there is nothing to
   * implement in the in-memory sibling and no half-stub that throws.
   *
   * `createMany` WITHOUT `skipDuplicates`: the caller has already checked every key against
   * the live set, so a unique violation here means a concurrent single-create won the race —
   * which must roll the batch back, not silently drop the losing rows and report success.
   *
   * No `loanCategories`, and that is the reason `program_name` is refused at the door: a
   * pasted row cannot express an assignment, and a catalog name with none is offerable
   * nowhere.
   */
  async insertMany(
    type: string,
    rows: readonly {
      key: string;
      labelAr: string;
      labelEn: string;
      parentKey: string | null;
      sortOrder: number;
    }[],
    createdBy: string,
  ): Promise<Array<{ id: string; key: string }>> {
    if (rows.length === 0) return [];
    await this.prisma.platformEnumeration.createMany({
      data: rows.map((r) => ({
        type,
        key: r.key,
        labelAr: r.labelAr,
        labelEn: r.labelEn,
        parentKey: r.parentKey,
        sortOrder: r.sortOrder,
        active: true,
        systemOnly: false,
        createdBy,
        updatedBy: createdBy,
      })),
    });
    // Re-read for the ids. `createMany` returns only a count, and the audit trail is the
    // only surviving record that a key ever existed (`remove()`'s own doc says so), so an
    // event without the row id it names would be the one gap worth avoiding. One query.
    return this.prisma.platformEnumeration.findMany({
      where: { type, key: { in: rows.map((r) => r.key) } },
      select: { id: true, key: true },
    });
  }

  // ---- Loan-category assignment -------------------------------------------

  /**
   * Every assignment row, keyed by enumeration id. Read whole rather than per
   * row: the assignment board renders the entire catalog in one page, so one
   * query beats N.
   */
  async categoryAssignments(filter?: { type?: string }): Promise<Map<string, LoanCategory[]>> {
    const rows = await this.prisma.platformEnumerationLoanCategory.findMany({
      where: filter?.type ? { enumeration: { type: filter.type } } : undefined,
      select: { enumerationId: true, category: true },
    });
    const map = new Map<string, LoanCategory[]>();
    for (const row of rows) {
      const list = map.get(row.enumerationId);
      if (list) list.push(row.category);
      else map.set(row.enumerationId, [row.category]);
    }
    return map;
  }

  /** One entry's current assignment set. */
  async categoriesOf(enumerationId: string): Promise<LoanCategory[]> {
    const rows = await this.prisma.platformEnumerationLoanCategory.findMany({
      where: { enumerationId },
      select: { category: true },
    });
    return sortCategories(rows.map((r) => r.category));
  }

  /**
   * Every assignment row's income BASES, keyed by enumeration id then category —
   * the sibling of `categoryAssignments`, read the same way and for the same
   * screen (the catalog list needs "which of these are meant to be sold without a
   * payslip" for all 16 names at once).
   *
   * Separate method rather than a widened return on `categoryAssignments`: that
   * one is also what the assignment board diffs for its audit payload, and a
   * shape change there would ripple into the audit log.
   */
  async incomeBasisAssignments(filter?: {
    type?: string;
  }): Promise<Map<string, IncomeBasesByCategory>> {
    const rows = await this.prisma.platformEnumerationLoanCategory.findMany({
      where: filter?.type ? { enumeration: { type: filter.type } } : undefined,
      select: { enumerationId: true, category: true, payslip: true, noPayslip: true },
    });
    const map = new Map<string, IncomeBasesByCategory>();
    for (const row of rows) {
      let byCategory = map.get(row.enumerationId);
      if (!byCategory) {
        byCategory = {};
        map.set(row.enumerationId, byCategory);
      }
      byCategory[row.category] = basesOfFlags(row);
    }
    return map;
  }

  /** One entry's bases per assigned category — what the detail screen's tabs read. */
  async incomeBasesOf(enumerationId: string): Promise<IncomeBasesByCategory> {
    const rows = await this.prisma.platformEnumerationLoanCategory.findMany({
      where: { enumerationId },
      select: { category: true, payslip: true, noPayslip: true },
    });
    const byCategory: IncomeBasesByCategory = {};
    for (const row of rows) byCategory[row.category] = basesOfFlags(row);
    return byCategory;
  }

  /**
   * Replace ONE pair's income basis. `updateMany` rather than `update`, so an
   * unassigned pair comes back as `0` for the service to reject instead of
   * throwing a Prisma not-found — and so this can never CREATE an assignment as a
   * side effect of setting a basis. Offering a name under a category is a
   * different decision, made on a different control.
   */
  async setIncomeBases(
    enumerationId: string,
    category: LoanCategory,
    bases: readonly IncomeBasis[],
  ): Promise<number> {
    const { count } = await this.prisma.platformEnumerationLoanCategory.updateMany({
      where: { enumerationId, category },
      data: flagsOfBases(bases),
    });
    return count;
  }

  /**
   * Replace one entry's assignment set atomically. Delete-then-insert rather
   * than diffing, so the written set is exactly the submitted set — a diff
   * leaves a stale row behind on any missed comparison.
   *
   * The first `$transaction` in this repository (every other write is a single
   * row): the delete and the insert are one fact, and a crash between them
   * would silently park the entry.
   */
  setCategories(enumerationId: string, categories: readonly LoanCategory[]): Promise<unknown> {
    return this.prisma.$transaction(async (tx) => {
      // Same parent lock, same reason, as `setCategories`.
      await tx.$executeRaw`SELECT 1 FROM platform_enumeration WHERE id = ${enumerationId} FOR UPDATE`;
      // Delete-then-insert would reset the income basis of every SURVIVING pair to
      // the column default, so a name offered under Personal + Car that loses Car
      // would quietly stop being sold without a payslip under Personal too. The
      // basis is carried across; only genuinely new pairs take a default, and that
      // default is `bornBasisFlags` rather than a literal — a create assigns no
      // category, so the first pair a name ever gets is written here.
      const before = await tx.platformEnumerationLoanCategory.findMany({
        where: { enumerationId },
        select: { category: true, payslip: true, noPayslip: true },
      });
      const kept = new Map(
        before.map((r) => [r.category, { payslip: r.payslip, noPayslip: r.noPayslip }]),
      );
      await tx.platformEnumerationLoanCategory.deleteMany({ where: { enumerationId } });
      // A loan type the name leaves takes the name's ticks and order there with it (v32.0.0):
      // the program is no longer sold there, so nothing there is asked or ordered any more.
      await tx.programNameQuestionAddition.deleteMany({
        where: { enumerationId, category: { notIn: [...categories] } },
      });
      await tx.programNameQuestionOrder.deleteMany({
        where: { enumerationId, category: { notIn: [...categories] } },
      });
      if (categories.length === 0) return;
      const row = await tx.platformEnumeration.findUnique({
        where: { id: enumerationId },
        select: { surrogateProductKey: true },
      });
      const linked = row?.surrogateProductKey != null;
      await tx.platformEnumerationLoanCategory.createMany({
        data: categories.map((category) => ({
          enumerationId,
          category,
          ...bornBasisFlags(kept, category, linked),
        })),
      });
      for (const category of categories) {
        if (!kept.has(category)) await tickLoanTypeQuestions(tx, [enumerationId], category);
      }
    });
  }

  /**
   * The active questions a surrogate product's ask board offers, with the two extra fields
   * that board decides on. See `FactCandidateQuestionRow`.
   *
   * ACTIVE ONLY, deliberately, and it is the pool that makes the refusal possible: a fact
   * bound to a parked question is dropped by `surrogateFactRegistry` and answers
   * `fact_not_answered` for every applicant, so "not in here" is what
   * `SURROGATE_FACT_QUESTION_INACTIVE` means.
   */
  async factCandidateQuestions(): Promise<FactCandidateQuestionRow[]> {
    const rows = await this.prisma.question.findMany({
      where: { isActive: true },
      select: {
        id: true,
        code: true,
        questionAr: true,
        questionEn: true,
        type: true,
        isRequired: true,
      },
      orderBy: [{ displayOrder: 'asc' }, { code: 'asc' }],
    });
    return rows.map((q) => ({
      id: q.id,
      code: q.code,
      labelAr: q.questionAr,
      labelEn: q.questionEn,
      type: q.type,
      isRequired: q.isRequired,
    }));
  }

  /** Question codes that exist at all (active or soft-deleted) — write validation. */
  /** Same as `setCategories`, for many entries in ONE transaction (column actions). */
  setCategoriesBulk(assignments: readonly EnumerationCategoryAssignment[]): Promise<unknown> {
    return this.prisma.$transaction(async (tx) => {
      // Lock every parent up front, in a deterministic order: locking lazily as
      // the loop reaches each row lets two bulk writes that touch the same names
      // in different orders deadlock.
      const ids = [...new Set(assignments.map((a) => a.enumerationId))].sort();
      for (const id of ids) {
        await tx.$executeRaw`SELECT 1 FROM platform_enumeration WHERE id = ${id} FOR UPDATE`;
      }
      // One read for every row the batch touches, before the loop: the born-basis
      // fallback needs the surrogate-product link, and asking per row would be N more
      // round trips inside a transaction that already holds every lock.
      const linkRows = await tx.platformEnumeration.findMany({
        where: { id: { in: ids } },
        select: { id: true, surrogateProductKey: true },
      });
      const linked = new Set(
        linkRows.filter((r) => r.surrogateProductKey != null).map((r) => r.id),
      );
      for (const a of assignments) {
        // Carried across exactly as in `setCategories` — a column action on the
        // board must not silently re-set the basis of pairs it keeps.
        const before = await tx.platformEnumerationLoanCategory.findMany({
          where: { enumerationId: a.enumerationId },
          select: { category: true, payslip: true, noPayslip: true },
        });
        const kept = new Map(
          before.map((r) => [r.category, { payslip: r.payslip, noPayslip: r.noPayslip }]),
        );
        await tx.platformEnumerationLoanCategory.deleteMany({
          where: { enumerationId: a.enumerationId },
        });
        // Ticks and order leave with the loan type, as in `setCategories`.
        await tx.programNameQuestionAddition.deleteMany({
          where: { enumerationId: a.enumerationId, category: { notIn: [...a.categories] } },
        });
        await tx.programNameQuestionOrder.deleteMany({
          where: { enumerationId: a.enumerationId, category: { notIn: [...a.categories] } },
        });
        if (a.categories.length === 0) continue;
        await tx.platformEnumerationLoanCategory.createMany({
          data: a.categories.map((category) => ({
            enumerationId: a.enumerationId,
            category,
            ...bornBasisFlags(kept, category, linked.has(a.enumerationId)),
          })),
        });
        for (const category of a.categories) {
          if (!kept.has(category)) await tickLoanTypeQuestions(tx, [a.enumerationId], category);
        }
      }
    });
  }

  setParentKeysBulk(
    assignments: readonly { id: string; parentKey: string | null }[],
  ): Promise<ParentKeyMove[]> {
    return this.prisma.$transaction(async (tx) => {
      // Same deterministic lock order as `setCategoriesBulk` above, for the same reason: two
      // board saves that touch the same rows in different orders would otherwise deadlock,
      // and an `updateMany` with `id IN (…)` gives no lock-order guarantee at all.
      const ids = [...new Set(assignments.map((a) => a.id))].sort();
      for (const id of ids) {
        await tx.$executeRaw`SELECT 1 FROM platform_enumeration WHERE id = ${id} FOR UPDATE`;
      }

      const before = await tx.platformEnumeration.findMany({
        where: { id: { in: ids } },
        select: { id: true, type: true, key: true, parentKey: true },
      });
      const byId = new Map(before.map((row) => [row.id, row]));

      const moves: ParentKeyMove[] = [];
      // Grouped by target, so the common case — "these nine compounds, into Class B" — is one
      // statement rather than nine. A no-op row is not written at all: the audit granularity
      // is one event per real change, and a row that did not move has no change to report.
      // Keyed `string | null` because `null` is a real target — the value is priced nowhere.
      // A Map handles it as a distinct key, so an unfile batch is still ONE `updateMany`.
      const byTarget = new Map<string | null, string[]>();
      for (const assignment of assignments) {
        const row = byId.get(assignment.id);
        if (row === undefined || row.parentKey === assignment.parentKey) continue;
        moves.push({
          id: row.id,
          type: row.type,
          key: row.key,
          from: row.parentKey,
          to: assignment.parentKey,
        });
        const bucket = byTarget.get(assignment.parentKey) ?? [];
        bucket.push(assignment.id);
        byTarget.set(assignment.parentKey, bucket);
      }

      for (const [parentKey, movedIds] of byTarget) {
        await tx.platformEnumeration.updateMany({
          where: { id: { in: movedIds } },
          data: { parentKey },
        });
      }
      return moves;
    });
  }

  async countChildren(childType: string, parentKey: string): Promise<number> {
    return this.prisma.platformEnumeration.count({
      where: { type: childType, parentKey, deprecatedAt: null },
    });
  }

  /**
   * What points at one value of an operator-created kind.
   *
   * Exactly one thing can: another value filed under it. A kind the operator invented is
   * named by no code path, keyed by no column, and reachable by an income rule only through
   * `factParentTable`, which reads the CHILD's answer and walks to this row — so deleting a
   * parent that still has children is the one destructive case, and it is the one counted.
   *
   * DEPRECATED children are excluded, matching `countChildren`: a deprecated value is already
   * out of every picker, and blocking a parent's delete on one would leave the operator no
   * move at all, since a deprecated row cannot be re-filed either.
   */
  private async countGenericReferences(
    defs: EnumerationTypeDefinitions,
    type: string,
    key: string,
  ): Promise<EnumerationReference[]> {
    const children = childTypesOf(defs, type);
    if (children.length === 0) return [];
    const counts = await Promise.all(
      children.map(async (childType) => ({
        source: childType,
        count: await this.prisma.platformEnumeration.count({
          where: { type: childType, parentKey: key, deprecatedAt: null },
        }),
      })),
    );
    return counts.filter((c) => c.count > 0);
  }

  /**
   * The catalog names taking their calculation from a surrogate product — what the product's
   * own screen lists, and what the switch-off confirmation counts.
   *
   * Keys rather than a count, unlike `countChildren`: a class board can say "4 values"
   * because the operator is looking at them, but the name linked to a product is on a
   * different screen entirely, so the consequence has to say WHICH to be actionable.
   *
   * It used to back a retire REFUSAL. Switching a product off is now allowed with names
   * still on it — that is the gesture's whole point — so this is what states the
   * consequence beforehand rather than what blocks it afterwards.
   *
   * DEPRECATED names are included on purpose: a deprecated name still quotes for the
   * programs already filed under it, so it is part of what stops quoting and the operator
   * must see it counted.
   */
  async programNamesLinkedTo(productKey: string): Promise<string[]> {
    const rows = await this.prisma.platformEnumeration.findMany({
      where: { type: 'program_name', surrogateProductKey: productKey },
      orderBy: { key: 'asc' },
      select: { key: true },
    });
    return rows.map((r) => r.key);
  }

  async updateById(id: string, patch: EnumerationUpdatePatch): Promise<EnumerationRow> {
    const data: Prisma.PlatformEnumerationUpdateInput = { updatedBy: patch.updatedBy };
    if (patch.labelAr !== undefined) data.labelAr = patch.labelAr;
    if (patch.labelEn !== undefined) data.labelEn = patch.labelEn;
    if (patch.parentKey !== undefined) data.parentKey = patch.parentKey;
    if (patch.surrogateProductKey !== undefined) {
      data.surrogateProductKey = patch.surrogateProductKey;
    }
    if (patch.sortOrder !== undefined) data.sortOrder = patch.sortOrder;
    if (patch.rangeFrom !== undefined) data.rangeFrom = patch.rangeFrom;
    if (patch.rangeTo !== undefined) data.rangeTo = patch.rangeTo;
    if (patch.incomePercent !== undefined) data.incomePercent = patch.incomePercent;

    if (patch.deprecate === true) {
      data.deprecatedAt = new Date();
      data.active = false;
    } else if (patch.active !== undefined) {
      data.active = patch.active;
    }

    const row = await this.prisma.platformEnumeration.update({ where: { id }, data });
    return toEnumerationRow(row);
  }

  /**
   * Everything that still names a `program_name` key — the check a hard delete
   * hangs on.
   *
   * Counted, not joined: neither column carries an FK (the catalog's unique key is
   * the composite `(type, key)`, so Postgres cannot enforce this), which is exactly
   * why the count has to exist in code. Applications count as much as programs: a
   * stored application uses the key to explain which programs it was narrowed to,
   * and deleting the row underneath it makes that explanation unrecoverable.
   *
   * Both reads live here rather than in their own feature repositories for the
   * same reason `countProgramNameUsage` does — bank-programs already depends on
   * this module, so importing back would close a cycle.
   */
  async countProgramNameReferences(key: string): Promise<{
    programs: number;
    applications: number;
  }> {
    const [programs, applications] = await Promise.all([
      this.prisma.bankProgram.count({ where: { programNameKey: key } }),
      this.prisma.application.count({ where: { programNameKey: key } }),
    ]);
    return { programs, applications };
  }

  /**
   * Everywhere a value of `type` is still named, per referencing surface — the
   * check EVERY hard delete hangs on, not just the catalog's.
   *
   * `null` means "this type's references cannot be counted", which is a refusal,
   * not zero. The distinction is the whole point: no enumeration key carries an FK
   * anywhere (the registry's unique key is the composite `(type, key)`), so Postgres
   * will happily delete a row half the platform still reads. A type whose readers
   * are not enumerated here must therefore be refused rather than guessed at — the
   * ghost rows A26 forbids.
   *
   * Every read lives here rather than in the owning feature's repository for the
   * same reason `countProgramNameUsage` does: bank-programs already depends on this
   * module, so importing back would close a cycle.
   */
  async countReferences(type: string, key: string): Promise<EnumerationReference[] | null> {
    // The gate, stated once. `countReferences` returning `null` is what refuses a delete, and
    // the switch below used to BE that list implicitly — so the admin rendered a Delete button
    // on every type and learned the answer from a 422. The gate is now the KIND's own
    // `deletable` flag (an early return, so it cannot drift from the cases), and it is served
    // on the type summary, which is what lets the board hide a button it knows will be refused.
    //
    // The flag was seeded from the old `DELETABLE_TYPES` verbatim, so no builtin changed hands.
    const defs = await this.typeDefinitions();
    if (!isDeletableType(defs, type)) return null;

    // A kind an operator created has no bespoke branch and needs none: nothing in the platform
    // reads it by name, so the only thing that can point at one of its values is a child value
    // filed under it. Counting that generically is what makes a new kind deletable at all —
    // falling through to `null` would have made every operator-made kind undeletable forever,
    // i.e. exactly the trap this feature exists to remove.
    if (!(BUILTIN_REFERENCE_COUNTED_TYPES as readonly string[]).includes(type)) {
      return this.countGenericReferences(defs, type, key);
    }

    switch (type) {
      case 'program_name': {
        const refs = await this.countProgramNameReferences(key);
        return [
          { source: 'bank_program', count: refs.programs },
          { source: 'application', count: refs.applications },
        ];
      }
      case 'product_category': {
        const programs = await this.prisma.bankProgram.count({
          where: { productCategory: key },
        });
        return [{ source: 'bank_program', count: programs }];
      }
      case 'required_document': {
        // Two surfaces with different consequences: a program DEMANDS the key,
        // an uploaded document IS one. Deleting under either leaves a string
        // nothing can render a label for.
        const [programs, documents] = await Promise.all([
          // Required or optional (v37.6.0): either way the program names the key.
          this.prisma.bankProgram.count({
            where: {
              OR: [{ requiredDocuments: { has: key } }, { optionalDocuments: { has: key } }],
            },
          }),
          this.prisma.document.count({ where: { documentType: key } }),
        ]);
        return [
          { source: 'bank_program', count: programs },
          { source: 'document', count: documents },
        ];
      }
      case 'governorate': {
        const customers = await this.prisma.customerAccount.count({ where: { governorate: key } });
        return [{ source: 'customer', count: customers }];
      }
      case 'employment_type': {
        const programs = await this.prisma.bankProgram.count({
          where: {
            eligibility: {
              path: ['acceptedEmploymentTypes'],
              array_contains: key,
            } as Prisma.JsonFilter,
          },
        });
        return [{ source: 'bank_program', count: programs }];
      }
      case 'transfer_type': {
        // BOTH spellings, because `normalizeEligibility` still reads the legacy
        // `acceptedTransferTypes` — counting only the current one would report a
        // program the engine actively filters on as not using the key at all.
        const programs = await this.prisma.bankProgram.count({
          where: {
            OR: [
              {
                eligibility: {
                  path: ['acceptedSalaryTransferTypes'],
                  array_contains: key,
                } as Prisma.JsonFilter,
              },
              {
                eligibility: {
                  path: ['acceptedTransferTypes'],
                  array_contains: key,
                } as Prisma.JsonFilter,
              },
            ],
          },
        });
        return [{ source: 'bank_program', count: programs }];
      }
      case 'surrogate_fact': {
        // WAS a single `count` on `incomeAssumption.strategy = 'fact:<key>'`, and that was
        // wrong for every product this platform actually sells: a predefined product
        // compiles to a PIPELINE, whose strategy is the constant `'steps'` and whose fact
        // keys live inside `steps[]` and `gates[]`. So the count was 0 and the delete guard
        // was decoration — recorded in CLAUDE.md as "Found, not fixed" since v18.4.0, by
        // which point the uncounted surfaces had grown to three.
        //
        // `surrogateFactReaders` is now the ONE answer to "what reads this fact", shared
        // with the untick guard on a product's step ① and built on the same `factsReadBy`
        // the rule validator uses. Counted per SURFACE, because the two program surfaces
        // are edited on different steps of the program's own form.
        const readers = await this.surrogateFactReaders(key);
        const bySource = new Map<string, number>();
        for (const reader of readers) {
          bySource.set(reader.source, (bySource.get(reader.source) ?? 0) + 1);
        }
        return [...bySource].map(([source, count]) => ({ source, count }));
      }
      default:
        return null;
    }
  }

  /**
   * Hard delete. `platform_enumeration_loan_category` and `surrogate_product_ask`
   * cascade with the row (both declare `onDelete: Cascade`), so this is one statement
   * and leaves no orphan assignment behind. (`platform_enumeration_question` was a
   * third; it is gone — v25.0.0.)
   *
   * Callers check references FIRST — see `countReferences`. Nothing at this layer
   * can refuse the delete, because nothing here knows what the key is worth.
   */
  async deleteById(id: string): Promise<void> {
    await this.prisma.platformEnumeration.delete({ where: { id } });
  }

  // ---- Nested lists (v37.7.0) -----------------------------------------------

  /** The values of `types` filed under any of `parentKeys` — deprecated ones included. */
  async findFiledUnder(
    types: readonly string[],
    parentKeys: readonly string[],
  ): Promise<EnumerationRow[]> {
    if (types.length === 0 || parentKeys.length === 0) return [];
    const rows = await this.prisma.platformEnumeration.findMany({
      where: { type: { in: [...types] }, parentKey: { in: [...parentKeys] } },
    });
    return rows.map(toEnumerationRow);
  }

  /** Many values in one statement: all go, or none does. */
  async deleteByIds(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.prisma.platformEnumeration.deleteMany({ where: { id: { in: [...ids] } } });
    this.cache.clear();
  }

  /**
   * Whole lists, their values with them, in one transaction. `types` deepest LAST, so the
   * kinds are dropped deepest first and no definition ever names a parent that is gone.
   */
  async deleteLevels(types: readonly string[]): Promise<void> {
    if (types.length === 0) return;
    await this.prisma.$transaction([
      this.prisma.platformEnumeration.deleteMany({ where: { type: { in: [...types] } } }),
      ...[...types]
        .reverse()
        .map((key) => this.prisma.enumerationTypeDef.delete({ where: { key } })),
    ]);
    this.cache.clear();
    this.invalidateTypeDefinitions();
  }
}

/**
 * A program whose rule reads a FACT about the applicant but carries no table to read
 * it with — the state in which it produces no income figure at all.
 *
 * "Reads a fact" is either of the two token families: the four frozen built-in methods
 * (`byMilitaryGrade` &c., which name a question in `SURROGATE_FACTS_BY_STRATEGY`) and
 * the registry's `fact:<key>`. Every other method reads a profile field or a scalar and
 * has nothing to key a table by, so an empty table is not a gap for them.
 *
 * Reads the JSON defensively: the column is `Json`, so anything could be in it, and an
 * unreadable blob is NOT counted rather than throwing on a list read.
 */
function readsAFactWithNoTable(rule: unknown): boolean {
  if (!rule || typeof rule !== 'object') return false;
  const r = rule as { strategy?: unknown; keyTable?: unknown; bands?: unknown };
  if (typeof r.strategy !== 'string') return false;
  const readsAFact =
    factKeyOf(r.strategy) !== null || (SURROGATE_FACTS_BY_STRATEGY[r.strategy]?.length ?? 0) > 0;
  if (!readsAFact) return false;
  const rows = Array.isArray(r.keyTable) ? r.keyTable.length : 0;
  const bands = Array.isArray(r.bands) ? r.bands.length : 0;
  return rows === 0 && bands === 0;
}

// ---- Boundary mapper (Prisma row -> domain row) --------------------------

/**
 * The selected columns → the domain row. `incomeRule` collapses BOTH JSON nulls
 * (SQL NULL and the literal `null`) to `null`, and a non-object blob with them: the
 * column is only ever written by this repository, but a hand-run SQL fix is exactly
 * the case where "no rule" must not read as a rule.
 */
/**
 * Has a bank actually stated something under this step or gate id?
 *
 * `applies` counts even though it is not a number: on a choice gate it is the whole of what
 * the bank said — "this condition is mine" — and losing it silently turns a refusal rule
 * off. Every other key is a figure or a table of them.
 */
function holdsAFigure(figures: unknown): boolean {
  if (figures === null || typeof figures !== 'object') return false;
  const f = figures as {
    valueEGP?: unknown;
    keyTable?: unknown[];
    bands?: unknown[];
    scalar?: { value?: unknown };
    minValue?: unknown;
    maxValue?: unknown;
    applies?: unknown;
  };
  const stated = (value: unknown): boolean => value !== undefined && value !== null && value !== '';
  return (
    stated(f.valueEGP) ||
    (f.keyTable?.length ?? 0) > 0 ||
    (f.bands?.length ?? 0) > 0 ||
    stated(f.scalar?.value) ||
    stated(f.minValue) ||
    stated(f.maxValue) ||
    f.applies === true
  );
}

function toProgramNameIncomeRuleRow(row: {
  id: string;
  key: string;
  labelAr: string;
  labelEn: string;
  incomeRule: unknown;
  templateSpec?: unknown;
  capDefaults?: unknown;
  dbrDefaults?: unknown;
  tenorDefaults?: unknown;
  loanAmountDefaults?: unknown;
  rateDefaults?: unknown;
  planDefaults?: unknown;
  iScoreDefaults?: unknown;
  valueSources: unknown;
  surrogateProductKey?: string | null;
  capOnly?: boolean;
  productLoanCategory?: LoanCategory | null;
}): ProgramNameIncomeRuleRow {
  return {
    id: row.id,
    key: row.key,
    labelAr: row.labelAr,
    labelEn: row.labelEn,
    incomeRule:
      row.incomeRule === null || typeof row.incomeRule !== 'object'
        ? null
        : (row.incomeRule as IncomeAssumptionConfig),
    templateSpec: asProductTemplate(row.templateSpec),
    capDefaults: asCapDefaultRows(row.capDefaults),
    dbrDefaults: asDbrDefaults(row.dbrDefaults),
    // Through the SAME reader the quote path uses, so the product screen and the engine
    // cannot disagree about whether a half-written blob counts as a stated duration.
    tenorDefaults: asTenorDefaults(row.tenorDefaults) ?? null,
    // Through the SAME reader the quote path uses, for the reason the duration above gives.
    loanAmountDefaults: asLoanAmountDefaults(row.loanAmountDefaults) ?? null,
    // Through the SAME reader the quote path uses, for the reason the two above give: a blob
    // whose selected figure is missing is no price there, and the screen must not show a rate
    // the engine will not quote.
    rateDefaults: asRateDefaults(row.rateDefaults) ?? null,
    // Through the SAME reader the quote path uses, for the same reason: a slot that is not
    // grid-shaped is dropped there, and the screen must not show a table the engine ignores.
    planDefaults: asPlanDefaults(row.planDefaults) ?? null,
    // Through the SAME reader the quote path uses, for the reason the three above give: a
    // blob that is not `{ bands: [...] }` with a row in it is no table there, and the screen
    // must not render tiers the engine will multiply nothing by.
    iScoreDefaults: asIScoreTiers(row.iScoreDefaults) ?? null,
    valueSources: (row.valueSources ?? {}) as Record<string, 'team_estimated'>,
    surrogateProductKey: row.surrogateProductKey ?? null,
    capOnly: row.capOnly ?? false,
    productLoanCategory: row.productLoanCategory ?? null,
  };
}

/**
 * A stored `capDefaults` column as the rows it holds, or null when it states none.
 *
 * The column's shape is `{ rows: [...] }` and this returns the ARRAY, because the wrapper
 * exists only so the column has somewhere to grow and every reader wants the rows. A column
 * that is not an object, or whose `rows` is not an array, reads as "no defaults" rather than
 * throwing: it is a starting point for a figure an operator types, so a half-written one must
 * not take a product's whole page down.
 */
function asCapDefaultRows(value: unknown): MaxLoanByFactRow[] | null {
  if (value === null || value === undefined || typeof value !== 'object') return null;
  const rows = (value as { rows?: unknown }).rows;
  return Array.isArray(rows) ? (rows as MaxLoanByFactRow[]) : null;
}

/**
 * A stored `dbrDefaults` column as the caps it holds, or null when it states none.
 *
 * Lenient on the cap defaults' terms: it only pre-fills a form, so a half-written blob keeps
 * the parts that are strings and drops the rest rather than taking the product page down.
 */
function asDbrDefaults(value: unknown): DbrDefaults | null {
  if (value === null || value === undefined || typeof value !== 'object') return null;
  const raw = value as { dbrCapPercent?: unknown; dbrCapPercentByEmploymentType?: unknown };
  const out: DbrDefaults = {};
  if (typeof raw.dbrCapPercent === 'string' && raw.dbrCapPercent !== '') {
    out.dbrCapPercent = raw.dbrCapPercent;
  }
  const byType = raw.dbrCapPercentByEmploymentType;
  if (byType !== null && typeof byType === 'object') {
    const kept = Object.fromEntries(
      Object.entries(byType as Record<string, unknown>).filter(
        (e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '',
      ),
    );
    if (Object.keys(kept).length > 0) out.dbrCapPercentByEmploymentType = kept;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** A stored `templateSpec` column as the form it holds, or null when there is no form. */
function asProductTemplate(value: unknown): ProductTemplate | null {
  return value === null || value === undefined || typeof value !== 'object'
    ? null
    : (value as ProductTemplate);
}

function toEnumerationRow(row: PlatformEnumeration): EnumerationRow {
  return {
    id: row.id,
    type: row.type,
    key: row.key,
    labelAr: row.labelAr,
    labelEn: row.labelEn,
    active: row.active,
    systemOnly: row.systemOnly,
    deprecatedAt: row.deprecatedAt,
    parentKey: row.parentKey,
    surrogateProductKey: row.surrogateProductKey,
    hasOwnIncomeRule: row.incomeRule !== null,
    sortOrder: row.sortOrder,
    rangeFrom: row.rangeFrom,
    rangeTo: row.rangeTo,
    incomePercent: row.incomePercent === null ? null : row.incomePercent.toString(),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Every relation is optional so callers that don't `include` them still map. */
type PlatformEnumerationWithCategories = PlatformEnumeration & {
  loanCategories?: { category: LoanCategory; payslip?: boolean; noPayslip?: boolean }[];
  boundQuestion?: {
    id: string;
    code: string;
    type: QuestionType;
    questionAr: string;
    questionEn: string;
    isActive: boolean;
    options: Array<{ code: string; labelAr: string; labelEn: string }>;
    /** Stored JSON. Optional so a caller selecting a narrower shape still type-checks. */
    enabledWhen?: unknown;
  } | null;
};

function toEnumerationMember(row: PlatformEnumerationWithCategories): EnumerationMember {
  return {
    type: row.type as EnumerationType,
    key: row.key,
    labelAr: row.labelAr,
    labelEn: row.labelEn,
    parentKey: row.parentKey,
    active: row.active,
    deprecated: row.deprecatedAt !== null,
    categories: sortCategories((row.loanCategories ?? []).map((c) => c.category)),
    incomeBases: incomeBasesOfRows(row.loanCategories),
    // Carried unconditionally, and null on every type that does not use it. On a
    // `surrogate_fact` this is what lets a product's own page list what IT asks before a
    // rule exists to derive that from; on a `program_name` it is where the calculation
    // comes from. Both readers are admin screens, and the customer projection strips it.
    surrogateProductKey: row.surrogateProductKey,
    boundQuestion: boundQuestionOf(row),
  };
}

/**
 * The bound question, as the admin needs to see it — including the two broken states.
 *
 * A question of an UNBINDABLE type (TEXT, MULTI_SELECT) cannot arrive through the write
 * path, which rejects it. It can still be read: an operator may change a bound
 * question's type on the questionnaire screen afterwards. Reported as unbound rather
 * than mapped, because a fact bound to a TEXT answer is exactly as unpriceable as a fact
 * bound to nothing, and the engine's registry read drops it for the same reason.
 */
function boundQuestionOf(row: PlatformEnumerationWithCategories): BoundQuestion | null | undefined {
  if (row.boundQuestion === undefined) return undefined;
  const q = row.boundQuestion;
  if (!q || !isBindableQuestionType(q.type)) return null;
  return {
    id: q.id,
    code: q.code,
    type: q.type as BindableQuestionType,
    labelAr: q.questionAr,
    labelEn: q.questionEn,
    active: q.isActive,
    options: q.options,
    // Read through the questionnaire's own rule reader, so "what is this gated on" and
    // "is this shown" can never answer differently about the same stored blob.
    enabledWhen: 'enabledWhen' in q ? enabledWhenGate({ enabledWhen: q.enabledWhen }) : undefined,
  };
}

/**
 * The stored basis flags, per category — the catalog's statement of how the name is
 * MEANT to be sold. Read-only on the member: nothing in the bank-program write path
 * consults it, so it can never refuse a save (v16.4.0's point, kept).
 *
 * `undefined` when the relation was not included, so a caller that selected only the
 * category is told "unknown" rather than "described in no way". A row selected WITHOUT
 * the two boolean columns is treated the same way, for the same reason.
 */
function incomeBasesOfRows(
  rows: { category: LoanCategory; payslip?: boolean; noPayslip?: boolean }[] | undefined,
): IncomeBasesByCategory | undefined {
  if (rows === undefined) return undefined;
  const out: IncomeBasesByCategory = {};
  for (const row of rows) {
    if (row.payslip === undefined || row.noPayslip === undefined) return undefined;
    out[row.category] = basesOfFlags({ payslip: row.payslip, noPayslip: row.noPayslip });
  }
  return out;
}

/**
 * The questions a name asks, as ticks, the moment it is offered under a loan type — whichever
 * screen gave it the loan type:
 *  - car (v37.1.0): "new or used?" and what it opens, the category, brand, price and down payment;
 *  - mortgage (v37.10.0): the situation, the unit's value and its type.
 * The other loan types tick nothing. Insert-only: an operator's own later untick is theirs.
 */
const TICKED_WHEN_OFFERED: Readonly<Partial<Record<LoanCategory, readonly string[]>>> = {
  car: CAR_QUESTION_CODES,
  mortgage: MORTGAGE_QUESTION_CODES,
};

async function tickLoanTypeQuestions(
  db: Pick<Prisma.TransactionClient, 'question' | 'programNameQuestionAddition'>,
  enumerationIds: readonly string[],
  category: LoanCategory,
): Promise<void> {
  const codes = TICKED_WHEN_OFFERED[category];
  if (codes === undefined) return;
  const questions = await db.question.findMany({
    where: { code: { in: [...codes] }, isActive: true },
    select: { id: true },
  });
  if (questions.length === 0) return;
  await db.programNameQuestionAddition.createMany({
    data: enumerationIds.flatMap((enumerationId) =>
      questions.map((q) => ({ enumerationId, category, questionId: q.id })),
    ),
    skipDuplicates: true,
  });
}
