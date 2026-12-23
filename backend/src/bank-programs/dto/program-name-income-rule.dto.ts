/**
 * The catalog program name's income rule — what the name reads the income from, and
 * the figures every bank selling it starts from.
 *
 * Lives in `bank-programs/` rather than `platform-enumerations/` because the ROW is
 * the only part of this that belongs to the registry. Everything that decides whether
 * the body is acceptable — `IncomeAssumptionConfigDto`, `validateIncomeRule`, the
 * registry context it needs, the typed 422s — is already here, and importing it the
 * other way round would make the two modules circular (bank-programs already depends
 * on platform-enumerations, never the reverse).
 */

import type { LoanCategory } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import type { IncomeAssumptionConfig } from '@/matching/types';
import type { ProductTemplate } from '@/matching/pipeline/product-template';
import type { TemplateStarter } from '@/matching/pipeline/product-template-starters';
import type { MaxLoanByFactRow } from '@/matching/pipeline/max-loan-by-fact';
import type { TenorDefaults } from '@/matching/pipeline/tenor-inherit';
import type { IScoreTiers } from '@/matching/pipeline/iscore';
import type { LoanAmountDefaults } from '@/matching/pipeline/loan-amount-inherit';
import type { RateDefaults } from '@/matching/pipeline/rate-inherit';
import type { DbrDefaults } from '@/platform-enumerations/platform-enumerations.repository';
import { RATE_BASES, type RateBasis } from '@/matching/pipeline/rate-basis';
import type { BlueprintCap } from '../blueprints/product-blueprint.types';
import {
  IncomeAssumptionConfigDto,
  IncomeBandDto,
} from './sub-configs/income-assumption-config.dto';
import { MaxLoanByFactRowDto } from './sub-configs/loan-limits-config.dto';
import { CoarseEmploymentPercentMap } from './sub-configs/eligibility-config.dto';
import { FactGridDto } from './sub-configs/fact-grid.dto';
import { DecimalRange } from '../../common/decorators/decimal-range.decorator';
import type { PlanDefaults } from '@/matching/pipeline/plan-inherit';

/**
 * The maximum-loan GRID a surrogate product declares — the axes and the row and column
 * keys, in the order the sheet prints them.
 *
 * An alias of `BlueprintCap` and deliberately not a restatement of it. The blueprint
 * registry is the single authority on what a product's grid is (`capShapeOf` resolves it at
 * read time for exactly that reason), and a hand-copied wire shape beside it would be a
 * second one — free to drift a field at a time, silently, because nothing compares them.
 *
 * FIGURES ARE NOT IN IT. What a bank lends against an answer is the bank's; what an
 * operator wants every new program to start from is the product's `capDefaults`, typed on
 * the product's own screen and carried separately.
 */
export type ProductCapShapeDto = BlueprintCap;

/**
 * One surrogate bank program filed under a catalog name.
 *
 * Declared ONCE and referenced by both carriers below, because they are the same list read
 * from two directions — a name's own programmes, and every programme reachable through a
 * product — and two inline literals are how one of them silently stops carrying a field.
 *
 * The names are here because a CODE is not an identity an operator holds. One product is
 * deliberately sold as several programmes off one mechanism (spec §10.7), so a screen
 * printing `ABK-PER-DOCTORS_CLINIC` and `ABK-PER-DOCTORS_PRACTICE` and nothing else cannot
 * say which is the clinic-owner table and which is half of it. Both locales travel and the
 * client picks, exactly as every other bank-facing payload does — never an English string
 * chosen on the server (Principle III / A2).
 */
export interface ProgramUnderNameDto {
  programCode: string;
  friendlyName: string;
  /** Nullable on the column, so nullable here — the reader falls back to `friendlyName`. */
  friendlyNameAr: string | null;
  /** `null` when the programme is filed under no bank. */
  bankNameEn: string | null;
  bankNameAr: string | null;
  /** `false` when it takes the catalog's figures instead of typing its own. */
  ownAmounts: boolean;
  /**
   * `false` when it states no loan duration of its own and reads the surrogate product's.
   *
   * A separate axis from `ownAmounts`: `amounts` says whose income tables a program quotes
   * from, and a bank that types its own tables has said nothing about how long it lends for.
   */
  ownTenor: boolean;
  /**
   * `false` when it states no I-SCORE TIERS of its own and reads the surrogate product's.
   *
   * A fourth axis, on exactly the terms the three around it are: whose income tables, how
   * long, how much, and what a bureau score is worth are four separate statements, and a
   * program can inherit any one of them without the others.
   */
  ownIScoreTiers: boolean;
  /**
   * `false` when it states no loan SIZE of its own and reads the surrogate product's.
   *
   * A third axis again: whose income tables (`ownAmounts`), how long (`ownTenor`) and how
   * much (`ownLoanAmounts`) are three separate statements, and a program can inherit any
   * one of them without the others.
   */
  ownLoanAmounts: boolean;
  /**
   * `false` when it states no INTEREST RATE of its own and reads the surrogate product's.
   *
   * A fifth axis on the same terms as the four around it. It is the one most programmes
   * created from now on will be on: the bank-program wizard no longer asks for a rate, so a
   * new program is priced by its product unless a seed or the API states otherwise.
   */
  ownRate: boolean;
  /**
   * True when this program reads the product's PLAN tables.
   *
   * The INVERSE of `ownTenor` beside it, and deliberately so: a duration is inherited by
   * stating nothing, and plans are inherited by saying so. Naming both `own*` would hide
   * that the two answer opposite questions.
   */
  followsPlans: boolean;
}

export class SetProgramNameIncomeRuleDto {
  /**
   * The rule, or `null` to say the name states nothing again.
   *
   * `null` is a real operation, not an omission: a name whose rule is cleared goes
   * back to "nobody has decided", which is what blocks the next surrogate program
   * from being filed under it until someone does. The clear is refused while any
   * program still inherits the figures (`INCOME_PROOF_IN_USE`).
   *
   * The rule NEVER carries `amounts` — that field says whose figures a BANK PROGRAM
   * uses, and a catalog name's figures are by definition its own. Sent anyway, it is
   * dropped rather than rejected: it is meaningless here, not wrong.
   */
  @ApiProperty({ type: IncomeAssumptionConfigDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => IncomeAssumptionConfigDto)
  incomeRule!: IncomeAssumptionConfigDto | null;

  /**
   * Estimate markers addressing the rule's own figures, rooted at `incomeRule.` —
   * `incomeRule.keyTable.professor.incomeEGP`, `incomeRule.bands.2.incomeEGP`.
   *
   * Sent WITH the rule, in one call, because they describe the same numbers: a save
   * that replaced the table and left the markers behind would point them at rows that
   * no longer exist.
   */
  @ApiPropertyOptional({
    type: Object,
    example: { 'incomeRule.keyTable.professor.incomeEGP': 'team_estimated' },
  })
  @IsOptional()
  @IsObject()
  valueSources?: Record<string, 'team_estimated'>;
}

/** What the catalog screen reads back after a write. */
export interface ProgramNameIncomeRuleResponseDto {
  programNameKey: string;
  labelAr: string;
  labelEn: string;
  incomeRule: IncomeAssumptionConfig | null;
  valueSources: Record<string, 'team_estimated'>;
  /**
   * The surrogate programs filed under this name, and whether each types its own
   * figures. The screen states "6 programs · 4 take these amounts · 2 set their own"
   * from this, and it is also what the operator needs in front of them before
   * changing the proof — the refusal names the same programs.
   */
  programs: ProgramUnderNameDto[];
  /**
   * v37.8.0 — the name's OWN debt-burden caps, or `null`. The catalog's figure only while the
   * name sells no surrogate product (then the product's apply); the name's page edits it.
   */
  dbrDefaults: DbrDefaults | null;
  /**
   * v37.8.0 — the program catalog's debt-burden caps for this name, as a bank program mirrors
   * them: the product's when the name sells one, the name's own otherwise. `null` when the
   * catalog states no flat cap here, and then no program can follow it.
   */
  catalogDbr: DbrDefaults | null;
  /**
   * v37.8.0 — every bank program under this name (any income basis), by whose caps it holds:
   * `following` mirror `catalogDbr`, `own` override it.
   */
  dbrPrograms: { following: string[]; own: string[] };
  /**
   * The surrogate product this name takes its calculation from, with the calculation
   * itself, or `null` when the name states its own rule.
   *
   * The RULE is carried, not just the key, and that is what the screen needs: `incomeRule`
   * above is NULL for a linked name, so without this the catalog page could render nothing
   * at all for the product it is selling. The screen shows this one read-only and links to
   * the product to edit it.
   */
  surrogateProduct: {
    key: string;
    labelAr: string;
    labelEn: string;
    active: boolean;
    incomeRule: IncomeAssumptionConfig | null;
    /**
     * The maximum-loan grid this product implies, or `null` when it declares none.
     *
     * Carried so a bank program's cap editor can stop being a build-your-own grid: the axes
     * and the keys come from here and only the amounts are the bank's. Resolved from the
     * blueprint registry on every read (`capShapeOf`), never stored — so a shape change is
     * a code change with a test behind it rather than a column that has gone stale.
     */
    cap: ProductCapShapeDto | null;
    /**
     * The amounts every new program under this name starts its grid from, or `null` when
     * the product states none — which is the state every product ships in.
     *
     * COPIED, not inherited: a program takes these once, at creation, and stores its own
     * copy. Editing them later moves no program that has already saved, which is correct on
     * a platform whose offers are immutable (Principle I / A6).
     */
    capDefaults: MaxLoanByFactRow[] | null;
    /**
     * The product's debt-burden caps, or `null` when it states none. MIRRORED (v37.8.0) into
     * every program under this name marked `dbrSource = 'catalog'` — see `catalogDbr`.
     */
    dbrDefaults: DbrDefaults | null;
    /**
     * The loan duration a program under this name falls back to when it states none.
     *
     * INHERITED, unlike `capDefaults` directly above — which is why both travel and why the
     * wizard renders them differently: a blank cap grid on a new program is a set of boxes
     * to fill, a blank duration is a live statement that this bank lends over the product's
     * months.
     */
    tenorDefaults: TenorDefaults | null;
    /**
     * The loan SIZE a program under this name falls back to when it states none.
     *
     * INHERITED on exactly the terms the duration above is, and rendered the same way: a
     * blank pair on a new program is a live statement that this bank lends the sizes the
     * product states, not two boxes somebody forgot.
     */
    loanAmountDefaults: LoanAmountDefaults | null;
    /**
     * The product's default INTEREST RATE, or `null` when it states none.
     *
     * The wizard reads this to say what a program under this name is PRICED at: its rate card
     * is gone, so a program that states nothing is quoted from here, and the step says so
     * rather than showing an empty box.
     */
    rateDefaults: RateDefaults | null;
    /** The product's default PLAN tables, or `null` when it states none. */
    planDefaults: PlanDefaults | null;
    /**
     * The product's default I-SCORE TIERS, or `null` when it states none — in which case
     * every program under it multiplies by 100%.
     */
    iScoreDefaults: IScoreTiers | null;
  } | null;
}

/** One surrogate product in the picker / the product list. */
export interface SurrogateProductSummaryDto {
  key: string;
  labelAr: string;
  labelEn: string;
  active: boolean;
  /** ISO timestamps, on the list (the catalog card shows them). */
  createdAt?: string;
  updatedAt?: string;
  /** The proof it reads — `IncomeAssumptionConfig['strategy']`, or null when it states none. */
  strategy: string | null;
  /**
   * What the calculation ARRIVES at: an assumed monthly income, or a borrowing ceiling.
   *
   * Read off the compiled rule, so it is answerable for a hand-built calculation too.
   */
  outputKind: 'monthlyIncome' | 'maxAmount' | null;
  /**
   * How many ways of reaching that figure the product offers — the thing that makes one
   * pipeline product different from another on a list.
   *
   * `null` for a hand-built calculation: it has no form, and counting the members of a
   * `coalesce` in a graph somebody wrote by hand would be a guess wearing a number.
   */
  wayCount: number | null;
  /**
   * The facts those ways read, in way order — what tells two products of the SAME shape
   * apart on a list. Two auto products both worked out one way by dividing a number the
   * customer states print the identical sentence without it, and read as one product entered
   * twice; with it they read "from the down payment" and "from total savings".
   *
   * Keys, not labels: the fact registry is already on the admin's side and resolves them per
   * locale. Can be SHORTER than `wayCount` — a flat-amount way states no fact — and empty for
   * a hand-built calculation, which has no form to read ways off.
   */
  readsFactKeys: string[];
  /** Catalog names taking their calculation from it. Empty means nothing sells it yet. */
  usedBy: string[];
  /**
   * Programs that cap their maximum by an answer THIS product asks for.
   *
   * A second measure of usage, and the only one that finds a cap-only product: it guesses no
   * income, so it is sold through no catalog name (`SURROGATE_PRODUCT_CAP_ONLY` refuses the
   * link), and `usedBy` is therefore empty for it however many banks quote a cap from it. Read
   * off `loanLimits`, so a program that caps by the answer counts whether or not it also runs
   * a calculation.
   */
  capPrograms: string[];
  /**
   * A cap-only product: it works out no income, so no catalog name may sell it
   * (`SURROGATE_PRODUCT_CAP_ONLY`). The board says so instead of asking for a name it would
   * refuse.
   */
  capOnly: boolean;
  /** v36.5.0 — the loan type the product is for; `null` = not said. A label, not a restriction. */
  loanCategory: LoanCategory | null;
  /**
   * What stops it going live, or `[]` when nothing does (v33.0.0). `no_calculation`: an
   * income or ceiling product with no calculation; `asks_nothing`: it reads no answer.
   * `PUT …/active {active: true}` refuses with `SURROGATE_PRODUCT_NOT_READY` while this is
   * non-empty, and the board reads an OFF product with reasons as a DRAFT.
   */
  notReady: SurrogateProductNotReadyReason[];
  /** How many answers it reads — its live ask rows. */
  askCount: number;
}

export type SurrogateProductNotReadyReason = 'no_calculation' | 'asks_nothing';

/** A surrogate product's own page: the calculation, and who uses it. */
export interface SurrogateProductDetailDto extends SurrogateProductSummaryDto {
  incomeRule: IncomeAssumptionConfig | null;
  /**
   * The maximum-loan grid this product's blueprint declares, or `null` when it declares
   * none. The same object the catalog name's response carries, from the same resolver — the
   * product's own page renders it and authors the amounts against it.
   */
  cap: ProductCapShapeDto | null;
  /** The default amounts, as `PUT :key/cap-defaults` last stored them. `null` = none. */
  capDefaults: MaxLoanByFactRow[] | null;
  /** The starting DBR caps, as `PUT :key/dbr-defaults` last stored them. `null` = none. */
  dbrDefaults: DbrDefaults | null;
  /**
   * The default loan duration, as `PUT :key/tenor-defaults` last stored it. `null` = none,
   * and every program under this product must then state its own.
   *
   * INHERITED, not copied: a program that states no months reads these at quote time, so
   * changing them moves every one of them and clearing them is refused while any does
   * (`SURROGATE_PRODUCT_TENOR_IN_USE`).
   */
  tenorDefaults: TenorDefaults | null;
  /**
   * The default loan size, as `PUT :key/loan-amount-defaults` last stored it. `null` = none,
   * and every program under this product must then state its own.
   *
   * INHERITED on the same terms as the duration above, and cleared under the same refusal
   * (`SURROGATE_PRODUCT_LOAN_AMOUNTS_IN_USE`).
   */
  loanAmountDefaults: LoanAmountDefaults | null;
  /**
   * The default INTEREST RATE, as `PUT :key/rate-defaults` last stored it. `null` = none,
   * and every program under this product must then state its own — which, since the wizard
   * stopped asking, means through a seed or the API.
   *
   * INHERITED on the same terms as the duration and the size above, and cleared under the
   * same refusal (`SURROGATE_PRODUCT_RATE_IN_USE`).
   */
  rateDefaults: RateDefaults | null;
  /**
   * The default PLAN tables — the rate, the term ceiling, the financed share and the floor —
   * every program that opted in reads (`bank_program.plansSource = 'product'`).
   *
   * INHERITED like the duration above, but only by a program that SAID SO: a blank grid on a
   * program already means "this bank does not price by that", so inheriting by absence would
   * hand every program under this product a table it never chose.
   */
  planDefaults: PlanDefaults | null;
  /**
   * The default I-SCORE TIERS, as `PUT :key/iscore-defaults` last stored them. `null` = none,
   * and every program under this product then multiplies by 100%.
   *
   * INHERITED like the duration above, and by ABSENCE rather than by opting in: a blank table
   * has never meant "this bank declines to score" — the compiled multiplier answered a blank
   * with a literal 100% long before the tiers were statable — so a blank means "nobody has
   * stated them". Cleared under NO refusal, unlike the duration: cleared tiers leave a
   * program multiplying by 100%, which is a priceable quote.
   */
  iScoreDefaults: IScoreTiers | null;
  /**
   * The friendly form the calculation was compiled from, or `null` when it was authored
   * through the raw step editor.
   *
   * The screen branches on exactly this: a form to reopen, or an honest line saying there
   * isn't one. Sent alongside `incomeRule` rather than instead of it, because the compiled
   * steps are still what the figures editor and the check panel read.
   */
  template: ProductTemplate | null;
  valueSources: Record<string, 'team_estimated'>;
  /**
   * Every bank program reachable through this product — the names that link to it, and
   * the programs filed under each. What makes "who is affected if I change this" a
   * question the screen can answer before the operator changes it.
   */
  names: Array<{
    key: string;
    /**
     * What the name is CALLED, in both locales. Both travel and the client picks
     * (Principle III / A2); a key that resolves to no row falls back to itself.
     */
    labelEn: string;
    labelAr: string;
    programs: ProgramUnderNameDto[];
  }>;
}

/**
 * A write of the friendly form.
 *
 * `template` is typed loosely on the wire and validated by `validateTemplate`, the same
 * posture `IncomeAssumptionConfigDto` already takes with a product rule's `output`. The
 * shape is a discriminated union several levels deep; `class-validator` can only express
 * it as a pile of conditional decorators that would then be a SECOND statement of the
 * rules, free to disagree with the compiler about what is buildable. One authority.
 */
export class SetSurrogateProductTemplateDto {
  @ApiProperty({ type: Object, description: 'The friendly form. Compiled server-side.' })
  @IsObject()
  template!: Record<string, unknown>;

  /**
   * The catalog's default figures, keyed by step and gate id.
   *
   * Sent WITH the form, in one call, and that is not a convenience: recompiling replaces the
   * step list, so a figures write landing a moment later would be writing against a shape
   * that no longer exists. One statement, one shape, one set of numbers.
   *
   * ABSENT means "keep what is stored" — pruned to the keys the new shape still has. The
   * form screen sends this only once the operator has touched a figure, so simply changing
   * the shape never blanks the defaults.
   */
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  stepParams?: Record<string, unknown>;

  /**
   * Estimate markers for the compiled figures, rooted at `incomeRule.` exactly as the raw
   * path does — the compile changes who WROTE the steps, never where a figure lives.
   */
  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  valueSources?: Record<string, 'team_estimated'>;
}

/** The starter library — shapes only. The admin supplies the words, in both locales. */
export type TemplateStarterDto = TemplateStarter;

/** What the form screen reads on open. */
export interface SurrogateProductTemplateResponseDto {
  key: string;
  labelAr: string;
  labelEn: string;
  template: ProductTemplate | null;
  /**
   * What the form compiles to right now, so the screen can render the calculation without
   * a second round trip — and so the operator sees the steps their answers produced rather
   * than being asked to trust that they produced any.
   */
  compiled: IncomeAssumptionConfig | null;
  /**
   * True when this calculation was authored by hand. The form cannot describe it, and
   * saying so is the honest state — see `PRODUCT_TEMPLATE_NOT_EDITABLE`.
   */
  advanced: boolean;
}

/**
 * The default maximum-loan AMOUNTS a surrogate product hands every new program under it.
 *
 * AMOUNTS ONLY. The axes and the row and column keys are the blueprint's and are resolved at
 * read time, so there is nothing here to state them with — which is what makes the grid and
 * the figures in it unable to disagree about what a row means.
 *
 * `rows` is REQUIRED and an EMPTY array is a real operation: it clears the defaults. Stored
 * as SQL NULL rather than as `{"rows": []}`, so "this product states no starting amounts"
 * has one spelling and a reader never has to know that two mean the same thing.
 *
 * The row shape is `MaxLoanByFactRowDto`, the one a bank program's own table already uses —
 * so the positive-amount rule, the band edges and the key pattern are stated once. A second
 * row class here would be a second answer to "what is a legal cell".
 */
export class SetSurrogateProductCapDefaultsDto {
  @ApiProperty({ type: [MaxLoanByFactRowDto], description: 'Empty clears the defaults.' })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => MaxLoanByFactRowDto)
  rows!: MaxLoanByFactRowDto[];
}

/**
 * The debt-burden caps a surrogate product hands every NEW program under it — the flat cap
 * and one per kind of applicant, under the bank program's own field names and validated by
 * the same rules (`(0, 100]`, coarse buckets only), so a copied figure can never be one the
 * bank's own save refuses.
 *
 * The flat cap is REQUIRED (operator's call): a product states the DBR its programs start
 * from. The per-applicant caps are optional. There is no clear — `dbr` is always an object.
 * Copied once at create, never read at quote time, so a change moves no live quote.
 */
export class SurrogateProductDbrDto {
  @ApiProperty({ example: '50' })
  @IsDefined()
  @DecimalRange({ min: '0.0001', max: '100', precision: 7, scale: 4 })
  dbrCapPercent!: string;

  @ApiPropertyOptional({ example: { salaried: '50', self_employed: '40' } })
  @IsOptional()
  @IsObject()
  @Validate(CoarseEmploymentPercentMap)
  dbrCapPercentByEmploymentType?: Record<string, string>;
}

/**
 * The same body for a program NAME's own caps (v37.8.0): one shape, one validation, so the
 * name page and the product page can never accept different figures.
 */
export class SetSurrogateProductDbrDefaultsDto {
  @ApiProperty({ type: SurrogateProductDbrDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => SurrogateProductDbrDto)
  dbr!: SurrogateProductDbrDto;
}

/**
 * The default loan duration a surrogate product hands every program under it.
 *
 * BOTH MONTHS OR NEITHER, and `null` is the clear. Three states and not four: a product
 * either states a duration or it does not, and a half-stated one is a range nobody stated.
 * Expressed as a nested object rather than two nullable scalars precisely so the pair cannot
 * come apart on the wire.
 *
 * Clearing is REFUSED while any program is reading it (`SURROGATE_PRODUCT_TENOR_IN_USE`) —
 * unlike CHANGING it, which is free and moves every one of them. The asymmetry is what the
 * two do to a program that states nothing: a change gives it different months, a clear gives
 * it none, and a loan with no term cannot be priced.
 */
export class SurrogateProductTenorDto {
  @ApiProperty({ minimum: 1, maximum: 480 })
  @IsInt()
  @Min(1)
  @Max(480)
  minMonths!: number;

  @ApiProperty({ minimum: 1, maximum: 480 })
  @IsInt()
  @Min(1)
  @Max(480)
  maxMonths!: number;
}

export class SetSurrogateProductTenorDefaultsDto {
  @ApiProperty({
    type: SurrogateProductTenorDto,
    nullable: true,
    description: 'Null clears the default duration.',
  })
  @ValidateIf((_, value) => value !== null)
  @ValidateNested()
  @Type(() => SurrogateProductTenorDto)
  tenor!: SurrogateProductTenorDto | null;
}

/**
 * The default loan SIZE a surrogate product hands every program under it.
 *
 * The sibling of `SurrogateProductTenorDto` in every respect: both amounts or neither,
 * `null` is the clear, and the pair is a nested object precisely so it cannot come apart on
 * the wire. Clearing is refused while any program is reading it
 * (`SURROGATE_PRODUCT_LOAN_AMOUNTS_IN_USE`) for the reason the duration's clear is: a change
 * gives an inheriting program different sizes, a clear gives it none, and a loan with no
 * size cannot be quoted.
 *
 * DECIMAL STRINGS (Principle I) — money never travels as a JSON number.
 */
export class SurrogateProductLoanAmountsDto {
  @ApiProperty({ example: '1000000' })
  @DecimalRange({ min: '0', max: '99999999999.99', precision: 13, scale: 2 })
  minAmountEGP!: string;

  @ApiProperty({ example: '3000000' })
  @DecimalRange({ min: '0', max: '99999999999.99', precision: 13, scale: 2 })
  maxAmountEGP!: string;
}

export class SetSurrogateProductLoanAmountDefaultsDto {
  @ApiProperty({
    type: SurrogateProductLoanAmountsDto,
    nullable: true,
    description: 'Null clears the default loan size.',
  })
  @ValidateIf((_, value) => value !== null)
  @ValidateNested()
  @Type(() => SurrogateProductLoanAmountsDto)
  loanAmounts!: SurrogateProductLoanAmountsDto | null;
}

/**
 * The default INTEREST RATE a surrogate product hands every program under it.
 *
 * ONE STATEMENT, not three fields side by side, and the nesting is what makes it one: the
 * rate, the BASIS it is charged on and the variable-rate disclosure cannot come apart on the
 * wire. A percentage on its own does not say what the customer pays — the same rate over the
 * same tenor buys 22–29% more loan reducing than flat — and `isVariableRate` decides WHICH
 * of the two figures is the price.
 *
 * The cross-field rule is the one a bank program's own save has always enforced
 * (`InvalidVariableRateConfigurationException`): variable takes `currentEffectiveRatePercent`
 * and no base rate, fixed takes `baseRatePercent` and no effective rate. It is checked at the
 * service layer, where the two fields can be compared.
 *
 * Clearing is REFUSED while any program is reading it (`SURROGATE_PRODUCT_RATE_IN_USE`) for
 * the reason the duration's clear is: a change gives an inheriting program a different price,
 * a clear gives it NONE, and a loan with no price cannot be quoted at all.
 */
export class SurrogateProductRateDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  isVariableRate!: boolean;

  @ApiProperty({ example: '24.0000', required: false })
  @IsOptional()
  @DecimalRange({ min: '0', max: '999.9999', precision: 7, scale: 4, nullable: true })
  baseRatePercent?: string;

  @ApiProperty({ example: '26.5500', required: false })
  @IsOptional()
  @DecimalRange({ min: '0', max: '999.9999', precision: 7, scale: 4, nullable: true })
  currentEffectiveRatePercent?: string;

  @ApiProperty({ example: 'CBE policy rate + 3%, reviewed quarterly', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  variableRateNote?: string;

  /**
   * `reducing` or `flat`. An UNKNOWN value is refused here rather than read as a default,
   * exactly as it is on a bank program's own pricing: at the wire boundary a typo is still
   * fixable by the person who made it, and absent already means `reducing`.
   */
  @ApiProperty({ enum: RATE_BASES, required: false })
  @IsOptional()
  @IsIn(RATE_BASES)
  rateBasis?: RateBasis;
}

export class SetSurrogateProductRateDefaultsDto {
  @ApiProperty({
    type: SurrogateProductRateDto,
    nullable: true,
    description: 'Null clears the default interest rate.',
  })
  @ValidateIf((_, value) => value !== null)
  @ValidateNested()
  @Type(() => SurrogateProductRateDto)
  rate!: SurrogateProductRateDto | null;
}

/**
 * The default PLAN tables a surrogate product hands the programs that opted in.
 *
 * Six INDEPENDENTLY optional grids, unlike the duration above's both-or-neither: those two
 * months are one range, these are six separate statements, and a product stating a rate
 * table and no floor has said one thing and declined to say another.
 *
 * The shallow shape is deliberate and matches `FactGridDto`'s own reasoning: the checks that
 * matter — whether an axis names a fact the registry can serve, whether a cell's key is an
 * option the bound question actually carries, and whether its figure is legal for that slot's
 * value kind — are questions about the registry and the whole table, and they run at the
 * service layer.
 */
export class SurrogateProductPlansDto {
  // `@ValidateIf(value !== undefined)`, never a bare `@IsOptional()`. That decorator skips
  // `null` as well as absent, so `{"plans":{"ltvCeilingByFact":null}}` walked straight past the
  // pipe — and the service's `config === undefined` test does not catch `null` either, so a
  // null slot reached `validateFactGrid` and was dereferenced. An untyped 500 on a request that
  // states no grid at all. There is no "clear one slot" spelling to preserve here: the whole
  // blob is replaced on every save, so an ABSENT slot already is the clear, and `null` says
  // nothing a caller needs to be able to say.
  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => FactGridDto)
  rateByFact?: FactGridDto;

  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => FactGridDto)
  minMonthsByFact?: FactGridDto;

  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => FactGridDto)
  maxMonthsByFact?: FactGridDto;

  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => FactGridDto)
  ltvCeilingByFact?: FactGridDto;

  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => FactGridDto)
  minAmountByFact?: FactGridDto;

  /**
   * Comprehensive cover on the car: a percent of its price, every policy year, keyed on the
   * deposit. The sixth plan table because an operator reads all six as one row of one card —
   * "20% down → 10% a year, 6–60 months, we finance 80%, not under a million, insure at 1%" —
   * and every one of them keys on the same axis.
   */
  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => FactGridDto)
  carInsuranceRateByFact?: FactGridDto;

  @ApiPropertyOptional({ description: "The car's age at the end of the loan, years, by deposit" })
  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => FactGridDto)
  maxCarAgeAtEndYearsByFact?: FactGridDto;

  @ApiPropertyOptional({ description: 'Interest-free years, by deposit (v37.0.0)' })
  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => FactGridDto)
  interestFreeYearsByFact?: FactGridDto;

  @ApiPropertyOptional({ description: 'The oldest the car may be today, years (v37.0.0)' })
  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => FactGridDto)
  maxVehicleAgeYearsByFact?: FactGridDto;
}

/**
 * The default I-SCORE TIER TABLE a surrogate product hands every program under it.
 *
 * Rows are `IncomeBandDto`, the same shape the tables were stored in when they lived in
 * `incomeRule.stepParams.iscore_band` — `incomeEGP` carries a PERCENTAGE, not money. The
 * misnaming is kept so the v30.3.0 migration was a MOVE rather than a rewrite of nine
 * products' figures.
 *
 * Shape only here. That the table starts at 0, leaves its top open and has no gap is decided
 * once in `validateIScoreTiers`, which the program save runs through too — so a table cannot
 * be accepted by one door and refused by the other.
 */
export class SurrogateProductIScoreTiersDto {
  @ApiProperty({ type: [IncomeBandDto] })
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => IncomeBandDto)
  bands!: IncomeBandDto[];
}

export class SetSurrogateProductIScoreDefaultsDto {
  @ApiProperty({
    type: SurrogateProductIScoreTiersDto,
    nullable: true,
    description: 'Null clears the default tiers; every program under it then multiplies by 100%.',
  })
  // `@ValidateIf` skipping only `null`, exactly as the plan tables below: `null` IS
  // meaningful — it is the clear — so it must reach the service rather than be skipped
  // unvalidated by a bare `@IsOptional()` (the trap recorded at v26.2.0).
  @ValidateIf((_, value) => value !== null)
  @ValidateNested()
  @Type(() => SurrogateProductIScoreTiersDto)
  tiers!: SurrogateProductIScoreTiersDto | null;
}

export class SetSurrogateProductPlanDefaultsDto {
  @ApiProperty({
    type: SurrogateProductPlansDto,
    nullable: true,
    description: 'Null clears the default plan tables.',
  })
  // `@ValidateIf` skipping only `null`, the mirror of the bank-side choice: here `null` IS
  // meaningful — it is the clear — so it must reach the service rather than be refused.
  @ValidateIf((_, value) => value !== null)
  @ValidateNested()
  @Type(() => SurrogateProductPlansDto)
  plans!: SurrogateProductPlansDto | null;
}

/**
 * Switch a surrogate product on or off — the whole body, because it is the whole decision.
 *
 * REQUIRED, not optional: absent would have to mean either "leave it" (a no-op request) or
 * "off" (a destructive default), and neither is a thing a caller should be able to say by
 * omission.
 *
 * No `deprecate` here, deliberately. `updateById` sets `deprecatedAt` on a deprecate and
 * clears it on nothing, so a product deprecated through this door could never be switched
 * back on. Deprecation stays on the generic enumerations endpoint, where an operator asking
 * for it is asking for something else.
 */
export class SetSurrogateProductActiveDto {
  @ApiProperty({ description: 'True to make the product quotable again; false to stop it.' })
  @IsBoolean()
  active!: boolean;
}
