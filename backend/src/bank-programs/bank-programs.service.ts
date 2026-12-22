import { Injectable } from '@nestjs/common';
import type { BankProgramType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { PrismaService } from '../infra/prisma/prisma.service';
import { AuditEventType } from '../common/audit/audit-event-types';
import { AuditEventRepository } from '../audit/audit-event.repository';
import {
  PlatformEnumerationsRepository,
  type DbrDefaults,
  type ProgramNameIncomeRuleRow,
  type ProgramUnderName,
} from '../platform-enumerations/platform-enumerations.repository';
import { PlatformEnumerationsAdminService } from '../platform-enumerations/platform-enumerations-admin.service';
import {
  capShapeOf,
  exclusiveFactKeysOf,
  isCapOnlyProduct,
  isCapOnlyProductKey,
} from './blueprints/product-blueprints';
import type { BlueprintCap } from './blueprints/product-blueprint.types';
import type { MaxLoanByFactConfig, MaxLoanByFactRow } from '@/matching/pipeline/max-loan-by-fact';
import { ProductAsksRepository } from './asks/product-asks.repository';
import {
  SetProgramNameIncomeRuleDto,
  SetSurrogateProductCapDefaultsDto,
  SetSurrogateProductLoanAmountDefaultsDto,
  SetSurrogateProductRateDefaultsDto,
  SetSurrogateProductTenorDefaultsDto,
  SetSurrogateProductDbrDefaultsDto,
  SetSurrogateProductIScoreDefaultsDto,
  SetSurrogateProductPlanDefaultsDto,
  SetSurrogateProductTemplateDto,
  type ProgramNameIncomeRuleResponseDto,
  type SurrogateProductDetailDto,
  type SurrogateProductNotReadyReason,
  type SurrogateProductSummaryDto,
  type SurrogateProductTemplateResponseDto,
} from './dto/program-name-income-rule.dto';
import {
  BankProgramHasOffersException,
  BankProgramNotFoundException,
  ConflictStaleDataException,
  DbrBandCapOutOfRangeException,
  DbrBandsInvalidException,
  DeprecatedEnumerationKeyException,
  DerivationArithmeticMismatchException,
  MaxLoanByFactInvalidException,
  SurrogateProductNoCapException,
  SurrogateProductLoanAmountsInUseException,
  SurrogateProductRateInUseException,
  SurrogateProductTenorInUseException,
  EnumerationRegistryUnavailableException,
  IncomeRuleBandsInvalidException,
  AdditionalIncomeInvalidException,
  IncomeRuleDbrOverrideInvalidException,
  IncomeRuleFactUnavailableException,
  ProductRuleInvalidException,
  ProgramIncomeWayConflictException,
  ProgramIncomeWayUnknownException,
  ProgramIncomeWayRequiredException,
  IncomeRuleDuplicateKeyException,
  IncomeRuleEmptyException,
  IncomeRuleIncomeInvalidException,
  IncomeRuleUnknownKeyException,
  ProgramRangeInvalidException,
  InvalidQualitativeReviewCeilingException,
  InvalidVariableRateConfigurationException,
  FactGridInvalidException,
  NoneTransferUnsafeException,
  ProgramCodeAlreadyInUseException,
  BankProgramNameTakenException,
  ProgramNameKeyNotInCategoryException,
  ProgramNameIncomeProofMismatchException,
  ProgramNameIncomeProofMissingException,
  IncomeProofInUseException,
  ProgramNameKeyUnknownException,
  ProgramNameRuleLinkedException,
  SurrogateProductNotFoundException,
  ValueSourcePathUnknownException,
  ValueSourceValueInvalidException,
  QualitativeReviewCeilingBelowBaseException,
  UnknownEnumerationKeyException,
  ProductTemplateInvalidException,
  ProductTemplateOrphansFiguresException,
  ProductTemplateRedefinesFiguresException,
  ProductTemplateNotEditableException,
} from '../common/errors/domain.exceptions';
import { type CarCondition, CreateBankProgramDto } from './dto/create-bank-program.dto';
import { UpdateBankProgramDto } from './dto/update-bank-program.dto';
import {
  buildProgramCodeBase,
  composeProgramCode,
  randomCodeSuffix,
} from './bank-program-code.util';
import {
  BankProgramListRowDto,
  BankProgramResponseDto,
  DeprecatedKeyDescriptor,
} from './dto/bank-program.response.dto';
import { ListBankProgramsQuery } from './dto/list-bank-programs.query';
import { BankProgramRepository, type JsonBlob } from './bank-programs.repository';
import {
  validateAgainstRegistry,
  validateDerivationArithmetic,
  validateRanges,
  ValidationContext,
} from './validation/cross-config.validators';
import { validateDbrBands } from './validation/dbr-bands.validator';
import { validateFactGrid } from './validation/fact-grid.validator';
import type { FactGridConfig } from '@/matching/pipeline/fact-grid';
import {
  catalogIncomeRulePaths,
  catalogIScoreDefaultsPaths,
  catalogPlanDefaultsPaths,
  estimatedPaths,
  newlyEstimatedPaths,
  pruneValueSources,
  validateValueSources,
  type MarkableProgramConfig,
  type ValueSourceMap,
  type ValueSourceViolation,
} from './validation/value-sources.validator';
import {
  collectIncomeRuleWarnings,
  stripForeignMethodConfig,
  validateIncomeRule,
  validateIScoreTiers,
  type IncomeRuleValidationContext,
  type IncomeRuleViolation,
  type IncomeRuleWarning,
} from './validation/income-rule.validator';
import {
  capGridDiff,
  validateCapAgainstProduct,
  validateCapRowsAgainstProduct,
  validateMaxLoanAdjustments,
  validateMaxLoanByFact,
  type MaxLoanByFactViolation,
} from './validation/max-loan-by-fact.validator';
import { DuplicateBankProgramDto } from './dto/duplicate-bank-program.dto';
import { normalizeIncomeAssumption } from '@/matching/pipeline/income-rule-normalize';
import type { LoanAmountDefaults } from '@/matching/pipeline/loan-amount-inherit';
import { effectiveRate } from '@/matching/pipeline/rate-inherit';
import type { RateDefaults, StoredPricing } from '@/matching/pipeline/rate-inherit';
import {
  catalogIScoreOf,
  catalogLoanAmountsOf,
  catalogPlansOf,
  catalogRateOf,
  catalogRuleOf,
  catalogTenorOf,
  dropClearedPolicy,
  effectiveIncomeRule,
  productKeyOf,
  stripCatalogStructure,
  stripInheritedAmounts,
  withStoredStructure,
  type CatalogRuleResolution,
} from '@/matching/pipeline/income-rule-inherit';
import type { TenorDefaults } from '@/matching/pipeline/tenor-inherit';
import type { IScoreTiers } from '@/matching/pipeline/iscore';
import { inheritsProductPlans, plansSourceOf } from '@/matching/pipeline/plan-inherit';
import {
  type CatalogDbr,
  type DbrSource,
  dbrSourceOf,
  mirrorsCatalogDbr,
  statesCatalogDbr,
  withCatalogDbr,
} from './dbr-mirror';
import { casesFromWire, casesToWire } from './validation/program-cases.validator';
import {
  compileTemplate,
  validateTemplate,
  waysOf,
  type ProductTemplate,
} from '@/matching/pipeline/product-template';
import {
  templateStarters,
  type TemplateStarter,
} from '@/matching/pipeline/product-template-starters';
import { paramKeysOf } from '@/matching/pipeline/product-rule';
import { quoteProgram } from '@/matching/pipeline/quote';
import { groupsFor } from '@/matching/pipeline/product-groups';
import { resolveAssumedIncome } from '@/matching/pipeline/income-resolver';
import { toBankProgramSnapshot } from './bank-program-snapshot.mapper';
import {
  IncomeRuleCheckDto,
  IncomeRuleDraftCheckDto,
  type IncomeRuleCheckResponseDto,
} from './dto/income-rule-check.dto';
import {
  KEY_TABLE_REGISTRY,
  KEY_TABLE_STRATEGIES,
  factKeyOf,
  type ApplicantProfile,
  type BankProgramSnapshot,
  type IncomeAssumptionConfig,
} from '@/matching/types';
import { ERROR_CODES } from '../common/errors/error-codes';
import { DomainException } from '../common/errors/domain.exceptions';
import { stableJson } from '../common/stable-json.util';

/**
 * Bank-program orchestration service.
 *
 * Phase 3 (US1) implements `create()` end-to-end.
 * Later phases extend `update()`, `toggle()`, `delete()`, `list()`, `findOne()`.
 *
 * Spec anchors (US1 only):
 *   FR-011a — variable-rate consistency
 *   FR-003a — qualitative-review ceiling rules
 *   FR-008s — derivation arithmetic guard
 *   FR-010 / FR-010c — enumeration validation + deprecated-key surface
 *   FR-012 — programCode uniqueness
 *   FR-031 — audit event emit
 */
/**
 * Stands in for the identity fields a DRAFT program has not got.
 *
 * A quote reads none of them, but the snapshot type requires all four, and a blank string
 * in a log line reads as data loss. This says what it is.
 */
const DRAFT_PROGRAM_SENTINEL = '(draft)';

/** `allowSharedName`: skip the one-program-per-name-per-bank check. The sheet seed only. */
interface NameAtBankOptions {
  allowSharedName?: boolean;
}

@Injectable()
export class BankProgramsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repo: BankProgramRepository,
    private readonly audit: AuditEventRepository,
    private readonly enums: PlatformEnumerationsRepository,
    // The ADMIN service, alongside the repository, for one reason: switching a product on
    // or off must write through the same path an operator's own edit does, so the audit
    // event, the cache invalidation and the retire guards stay one implementation. Every
    // read below still goes through the repository.
    private readonly enumsAdmin: PlatformEnumerationsAdminService,
    // The ask table, read-only and for one question: which answers each product asks for, so
    // a cap-only product's usage can be found at all. LAST in the list, because eight tests
    // build this service positionally and appending is the one change that leaves the
    // meaning of every existing argument alone.
    private readonly productAsks: ProductAsksRepository,
  ) {}

  // --- CREATE (US1) --------------------------------------------------------

  async create(
    dto: CreateBankProgramDto,
    actor: { id: string; sourceIp: string | null },
    opts: NameAtBankOptions = {},
  ): Promise<BankProgramResponseDto> {
    // Fail-closed registry availability check.
    if (!(await this.enums.isAvailable())) {
      throw new EnumerationRegistryUnavailableException();
    }

    // Read ONCE and threaded through: the persist strip, the validation and the coverage
    // warnings all need the catalog's structure, and `programNameIncomeRules` is uncached.
    const catalogResolution = await this.catalogResolutionFor(dto.programNameKey);
    const catalogRule = catalogRuleOf(catalogResolution);

    // The debt burden FIRST (v37.7.0), so every check below validates the caps as stored.
    const dbrSource = await this.applyDbrSource(dto);

    // The rule AS IT WILL BE STORED, not as it arrived: `runCrossConfigChecks`
    // validates this exact object, so the save can never persist a shape nothing
    // checked (see `persistableIncomeAssumption`).
    const persistedRule = this.persistableIncomeAssumption(dto);

    // Cross-config + registry validation.
    await this.runCrossConfigChecks(dto, { incomeAssumption: persistedRule, catalogResolution });

    // Resolve the program code: auto-generated when the admin doesn't supply one
    // (A33 — codes are never hand-typed). The generation loop already guarantees
    // uniqueness; this check still guards an explicitly-supplied code.
    const programCode = dto.programCode ?? (await this.generateProgramCode(dto));

    // Uniqueness check (defense-in-depth above Prisma's unique constraint).
    const existing = await this.repo.findByProgramCode(programCode);
    if (existing) {
      throw new ProgramCodeAlreadyInUseException(programCode);
    }
    if (!opts.allowSharedName) {
      await this.assertNameFreeAtBank({
        bankId: dto.bankId ?? null,
        bankName: dto.bankName,
        productCategory: dto.productCategory,
        programNameKey: dto.programNameKey,
        carCondition: carConditionFor(dto.productCategory, dto.carCondition),
      });
    }

    // The EFFECTIVE rule — the bank's figures under the catalog's structure — because a
    // program on its own amounts stores no `steps` at all and the coverage walk would find
    // nothing to check. Same merge the validator two blocks up already runs.
    const warnings = await this.incomeRuleWarnings({
      dto,
      persisted: persistedRule,
      effective: effectiveIncomeRule(persistedRule, catalogRule),
      programCode,
    });

    // Feature 011 — markers are validated on create too. A program created WITH an
    // estimate SAVES fine (FR-034) but must not be born LIVE: programs are created
    // active by default, so without this a create would walk straight past the
    // activation gate `toggle` enforces and ship an unconfirmed number.
    const markerConfig = { ...dto, incomeAssumption: persistedRule };
    // No `previousConfig`: a program being created has no past, so no marker on it
    // can be stale — every unknown path here really is a client error.
    throwOnValueSourceViolation(validateValueSources(dto.valueSources, markerConfig));
    const persistedSources = pruneValueSources(dto.valueSources, markerConfig);
    // A marker no longer decides whether a new program is born live: the control that
    // set one is gone from both screens, so this could only ever have been triggered by
    // an API caller — and would have created an inactive program for a reason no operator
    // could see or clear.
    const createdWithEstimates = false;

    // Persist + emit audit in one transaction.
    const program = await this.prisma.$transaction(async (tx) => {
      const created = await this.repo.create(
        {
          programCode,
          bankName: dto.bankName,
          bankId: dto.bankId,
          friendlyName: dto.friendlyName,
          friendlyNameAr: dto.friendlyNameAr,
          programNameKey: dto.programNameKey,
          programType: dto.programType,
          productCategory: dto.productCategory,
          // Inactive when it carries an unconfirmed number (FR-033). The admin
          // switches it on from the detail page once the bank has confirmed, which is
          // the same gate every other program passes through.
          active: !createdWithEstimates,
          isShariaCompliant: dto.isShariaCompliant ?? false,
          // Written on every save, `null` when absent. The PUT is a full replacement, so an
          // omitted field has to mean "this bank's own" — leave it untouched and a program
          // that once took the product's plans could never be given back its own.
          plansSource: dto.plansSource ?? null,
          dbrSource,
          carCondition: carConditionFor(dto.productCategory, dto.carCondition),
          cases: casesFromWire(dto.cases) as unknown as JsonBlob | null,
          operatorNotes: dto.operatorNotes,
          operatorTips: dto.operatorTips,
          requiredDocuments: dto.requiredDocuments,
          optionalDocuments: optionalDocumentsOf(dto),
          tenor: dto.tenor,
          loanLimits: dto.loanLimits,
          pricing: dto.pricing,
          eligibility: dto.eligibility,
          performanceCriteria: dto.performanceCriteria ?? null,
          incomeAssumption: persistedRule,
          fees: dto.fees,
          valueSources: persistedSources,
          createdBy: actor.id,
          updatedBy: actor.id,
        },
        tx,
      );

      await this.audit.create(
        {
          actorId: actor.id,
          targetId: null,
          bankProgramId: created.id,
          eventType: AuditEventType.BANK_PROGRAM_CREATED,
          sourceIp: actor.sourceIp,

          payload: {
            programCode: created.programCode,
            friendlyName: created.friendlyName,
            bankName: created.bankName,
            productCategory: created.productCategory,
            active: created.active,
          },
        },
        tx,
      );

      return created;
    });

    return this.toResponse(program, [], {
      warnings,
      ...(createdWithEstimates ? { deactivatedByEstimate: true } : {}),
    });
  }

  // --- DUPLICATE (feature 010, FR-013) -------------------------------------

  /**
   * Copy an existing program into a new INACTIVE draft. Every configuration blob
   * is carried verbatim; only the identity fields the admin supplies differ.
   *
   * The copy is created inactive so a half-edited duplicate can never reach the
   * matching engine — the admin activates it from the detail page once reviewed.
   * No cross-config revalidation runs: the source already passed it and nothing
   * that validation looks at changes.
   */
  async duplicate(
    sourceProgramCode: string,
    dto: DuplicateBankProgramDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<BankProgramResponseDto> {
    const source = await this.repo.findByProgramCode(sourceProgramCode);
    if (!source) {
      throw new BankProgramNotFoundException({ programCode: sourceProgramCode });
    }

    const programCode =
      dto.programCode ??
      (await this.generateProgramCode({
        bankName: source.bankName,
        productCategory: source.productCategory,
      }));

    const existing = await this.repo.findByProgramCode(programCode);
    if (existing) {
      throw new ProgramCodeAlreadyInUseException(programCode);
    }

    // A copy stays the same archetype unless the admin re-classifies it. A
    // pre-catalog source has no archetype, so duplicating it forces a choice.
    // A copy inherits `source.productCategory` (below), so that is the category
    // the possibly-new name has to be assigned to. `DuplicateBankProgramDto`
    // carries no category of its own.
    const programNameKey = dto.programNameKey ?? source.programNameKey ?? '';
    await this.assertProgramNameKey(programNameKey, source.productCategory, {
      // Same grandfather rule as `update()`: a straight copy that keeps the
      // source's name and category is not moving anything.
      skipProgramNameCategoryCheck: programNameKey === source.programNameKey,
    });
    // The copy sits at the same bank in the same loan type, so a straight copy that keeps the
    // source's name is exactly the second program under one name this refuses.
    await this.assertNameFreeAtBank({
      bankId: source.bankId,
      bankName: source.bankName,
      productCategory: source.productCategory,
      programNameKey,
      carCondition: source.carCondition ?? null,
    });

    // A copy keeps its source's debt-burden posture (v37.7.0). A follower filed under another
    // name mirrors THAT name's caps; under a name whose catalog states none it keeps the
    // source's figures as its own.
    const copiedDbr =
      dbrSourceOf(source.dbrSource) === 'catalog'
        ? await this.catalogDbrFor(programNameKey)
        : null;

    const program = await this.prisma.$transaction(async (tx) => {
      const created = await this.repo.create(
        {
          programCode,
          bankName: source.bankName,
          bankId: source.bankId,
          friendlyName: dto.friendlyName,
          friendlyNameAr: dto.friendlyNameAr ?? null,
          programNameKey,
          programType: source.programType,
          productCategory: source.productCategory,
          active: false,
          isShariaCompliant: source.isShariaCompliant,
          plansSource: source.plansSource,
          dbrSource: copiedDbr === null ? (source.dbrSource === null ? null : 'own') : 'catalog',
          carCondition: source.carCondition ?? null,
          cases: (source.cases ?? null) as JsonBlob | null,
          operatorNotes: source.operatorNotes,
          operatorTips: source.operatorTips,
          requiredDocuments: source.requiredDocuments,
          optionalDocuments: source.optionalDocuments,
          tenor: source.tenor as JsonBlob,
          loanLimits: source.loanLimits as JsonBlob,
          pricing: source.pricing as JsonBlob,
          eligibility: (copiedDbr === null
            ? source.eligibility
            : withCatalogDbr(source.eligibility as object, copiedDbr)) as JsonBlob,
          performanceCriteria: (source.performanceCriteria as JsonBlob) ?? null,
          incomeAssumption: source.incomeAssumption as JsonBlob,
          fees: source.fees as JsonBlob,
          // The markers travel WITH the numbers they describe (FR-033). Omitting
          // them laundered every team-estimated figure into a copy the activation
          // gate no longer blocked: same guessed rate, `valueSources: {}`, and the
          // copy could be switched live on it and never appeared on the waiting
          // list. A duplicate is the same unconfirmed data under a new code.
          valueSources: source.valueSources as JsonBlob,
          createdBy: actor.id,
          updatedBy: actor.id,
        },
        tx,
      );

      await this.audit.create(
        {
          actorId: actor.id,
          targetId: null,
          bankProgramId: created.id,
          eventType: AuditEventType.BANK_PROGRAM_CREATED,
          sourceIp: actor.sourceIp,
          payload: {
            programCode: created.programCode,
            friendlyName: created.friendlyName,
            bankName: created.bankName,
            productCategory: created.productCategory,
            active: created.active,
            duplicatedFrom: source.programCode,
          },
        },
        tx,
      );

      return created;
    });

    return this.toResponse(program, []);
  }

  /**
   * Build a readable, unique program code from bank + category, e.g.
   * `ABK-PERSONAL-A3F9`. Retries the random suffix until the code is free;
   * falls back to a timestamp suffix in the (practically impossible) event
   * every attempt collides.
   */
  private async generateProgramCode(dto: {
    bankName: string;
    productCategory: string;
  }): Promise<string> {
    const base = buildProgramCodeBase(dto.bankName, dto.productCategory);
    for (let i = 0; i < 50; i++) {
      const candidate = composeProgramCode(base, randomCodeSuffix());
      if (!(await this.repo.findByProgramCode(candidate))) return candidate;
    }
    return composeProgramCode(base, Date.now().toString(36).toUpperCase());
  }

  // --- Cross-config + registry validation ---------------------------------

  private async runCrossConfigChecks(
    dto: CreateBankProgramDto | UpdateBankProgramDto,
    opts: {
      skipProgramNameCategoryCheck?: boolean;
      /**
       * The income rule to validate. ALWAYS the shape that is about to be persisted
       * (`persistableIncomeAssumption`), never the raw DTO: the two differ — the raw
       * body may carry a legacy table the normalizer turns into bands, and the
       * canonical bands are what the engine reads. Validating the raw body let an
       * unchecked shape reach the database and rejected legacy shapes the strip was
       * written to preserve, so the save path and the check endpoint (US3, which
       * validates the normalized draft) disagreed about the same rule.
       */
      incomeAssumption?: IncomeAssumptionConfig;
      /**
       * The catalog name's resolution, already read by the caller. Threaded through rather
       * than re-read: `programNameIncomeRules` is uncached, and both the strip and the
       * validation below need the same answer — two reads is two chances for them to differ
       * mid-save. The RESOLUTION and not the bare rule, because the validator also needs to
       * know whether a surrogate product stands behind it (`surrogateProductKey`).
       */
      catalogResolution?: CatalogRuleResolution;
      /**
       * The income proof this program already had under this same name. Present only
       * on `update()`, and only to grandfather an UNCHANGED pair — see
       * `assertIncomeProofMatchesName`.
       */
      storedIncomeProof?: string;
    } = {},
  ): Promise<void> {
    // A program names one predefined program from the catalog, never free text.
    await this.assertProgramNameKey(dto.programNameKey, dto.productCategory, opts);
    const catalogResolution =
      opts.catalogResolution ?? (await this.catalogResolutionFor(dto.programNameKey));
    const catalogRule = catalogRuleOf(catalogResolution);
    const persistedRule =
      opts.incomeAssumption ??
      this.persistableIncomeAssumption(dto as CreateBankProgramDto | UpdateBankProgramDto);
    // One name, one income proof.
    await this.assertIncomeProofMatchesName({
      programNameKey: dto.programNameKey,
      programType: dto.programType,
      strategy: persistedRule.strategy,
      storedIncomeProof: opts.storedIncomeProof,
    });
    // Nothing constrains the income BASIS (v16.4.0). No category implies it (v16.0.0),
    // and the catalog name no longer carries a payslip / no-payslip tick either: the
    // bank picks it on this program (`programType`), which is the only place it is
    // stated. The catalog counts what banks picked and enforces nothing.

    // FR-011a — variable-rate consistency.
    const { isVariableRate, baseRatePercent, currentEffectiveRatePercent } = dto.pricing;
    if (isVariableRate) {
      if (!currentEffectiveRatePercent || currentEffectiveRatePercent.length === 0) {
        throw new InvalidVariableRateConfigurationException(
          'currentEffectiveRate',
          'currentEffectiveRate is REQUIRED when isVariableRate=true',
        );
      }
      if (baseRatePercent && baseRatePercent.length > 0) {
        throw new InvalidVariableRateConfigurationException(
          'baseRate',
          'baseRate MUST be empty when isVariableRate=true',
        );
      }
    } else {
      if (
        (!baseRatePercent || baseRatePercent.length === 0) &&
        !this.aRateGridPrices(dto, catalogResolution) &&
        catalogRateOf(catalogResolution) === undefined
      ) {
        // THE PRODUCT'S PRICE IS AN ANSWER, which is the arm this check grew when the rate
        // card was deleted from the wizard (v30.4.0). A program under a name whose product
        // states a rate is priced by it — `effectiveRate` merges it into the snapshot before
        // the cascade runs — so demanding a figure here would be demanding one the engine
        // never reads, the same defect `aRateGridPrices` beside it exists to stop.
        //
        // It is NOT relaxed into "a linked product exists": a product that states no rate
        // leaves the program unpriceable, and that is exactly what this refusal is for.
        throw new InvalidVariableRateConfigurationException(
          'baseRate',
          'baseRate is REQUIRED when isVariableRate=false',
        );
      }
      if (currentEffectiveRatePercent && currentEffectiveRatePercent.length > 0) {
        throw new InvalidVariableRateConfigurationException(
          'currentEffectiveRate',
          'currentEffectiveRate MUST be empty when isVariableRate=false',
        );
      }
    }

    // FR-003a — qualitative-review ceiling rules.
    const qrMax = dto.loanLimits.qualitativeReviewMaxEGP;
    if (qrMax) {
      if (!dto.eligibility.requiresQualitativeReview) {
        throw new InvalidQualitativeReviewCeilingException();
      }
      const baseMax = dto.loanLimits.maxAmountEGP;
      if (!baseMax) {
        throw new QualitativeReviewCeilingBelowBaseException({
          qualitativeReviewMaxEGP: qrMax,
          maxEGP: '0',
        });
      }
      const qrDec = new Decimal(qrMax);
      const baseDec = new Decimal(baseMax);
      if (!qrDec.greaterThan(baseDec)) {
        throw new QualitativeReviewCeilingBelowBaseException({
          qualitativeReviewMaxEGP: qrMax,
          maxEGP: baseMax,
        });
      }
    }

    // FR-014 (feature 010) — no inverted or empty amount / tenor / age range.
    //
    // `productStatesTenor` is what makes a BLANK duration legal: it means "read the
    // surrogate product's" (`effectiveTenor`), which is only true of a program whose catalog
    // name has a product standing behind it that states one. Read off the SAME resolution
    // the income figures were merged from, so the two cannot disagree about which product
    // this program sits under.
    const rangeViolation = validateRanges(dto, {
      productStatesTenor: catalogTenorOf(opts.catalogResolution) !== undefined,
      // The SIZE, on the same terms and read off the same resolution.
      productStatesLoanAmounts: catalogLoanAmountsOf(opts.catalogResolution) !== undefined,
    });
    if (rangeViolation) {
      throw new ProgramRangeInvalidException(rangeViolation);
    }

    // FR-016 … FR-019 (feature 010) — banded DBR table, when the program uses one.
    const bandViolation = validateDbrBands(dto.eligibility.dbrBands);
    if (bandViolation?.kind === 'capOutOfRange') {
      throw new DbrBandCapOutOfRangeException({
        index: bandViolation.index,
        capPercent: bandViolation.capPercent,
      });
    }
    if (bandViolation?.kind === 'invalid') {
      throw new DbrBandsInvalidException({
        reason: bandViolation.reason,
        index: bandViolation.index,
      });
    }

    // FR-006 … FR-012 (feature 011) — the income rule's rows, bands, keys and
    // DBR override. Validated for EVERY program type, not only
    // `income_surrogate`: a rule that the program's type currently hides is
    // ignored and reported rather than deleted (FR-001 edge case), and a table
    // saved with a duplicate key or a zero income would be just as broken the day
    // someone re-typed the program.
    //
    // Validated as the ENGINE will see it: a program on catalog amounts stores no
    // table of its own, so validating the persisted blob would report `INCOME_RULE_EMPTY`
    // for the case the screen defaults to. The merge is also what makes the check
    // meaningful — a catalog table with a dead key must fail the bank's save too,
    // because it is the bank's quote that breaks.
    // Whether a surrogate product stands behind the rule decides whether "exactly one way" is
    // asked — read off the SAME resolution the figures were merged from, so the two cannot
    // disagree about which product this program sits under.
    const productKey = productKeyOf(catalogResolution);
    const ruleViolation = await validateIncomeRule(
      effectiveIncomeRule(persistedRule, catalogRule),
      this.incomeRuleContext(),
      productKey === undefined ? {} : { surrogateProductKey: productKey },
    );
    if (ruleViolation) throw incomeRuleException(ruleViolation);

    // §10.2 — the program's maximum-loan table keyed by an answer. Validated beside the
    // income rule and through the SAME injected registry context: the two tables are keyed
    // by facts from one registry, and asking twice invites the two answers to differ.
    const capViolation = await validateMaxLoanByFact(
      dto.loanLimits.maxLoanByFact,
      this.incomeRuleContext(),
    );
    const adjustmentViolation = await validateMaxLoanAdjustments(
      dto.loanLimits.maxLoanAdjustments,
      this.incomeRuleContext(),
    );
    // The product's own axes, when its catalog name resolves to one. The grid is the
    // PRODUCT's and only the amounts are the bank's, so a table keyed by a different fact is
    // not a variant of it — it is a second grid filed under the product's name, with every
    // figure in it under keys the product screen cannot show. `onNoMatch` is deliberately
    // not compared; see `validateCapAgainstProduct`.
    const shapeViolation = validateCapAgainstProduct(
      dto.loanLimits.maxLoanByFact,
      await this.productCapShapeFor(dto.loanLimits.maxLoanByFact, dto.programNameKey ?? null),
    );
    const capOrAdjustmentViolation = capViolation ?? adjustmentViolation ?? shapeViolation;
    if (capOrAdjustmentViolation) {
      throw this.maxLoanByFactException(capOrAdjustmentViolation);
    }

    // FR-008s — derivation arithmetic.
    const mismatch = validateDerivationArithmetic(dto.pricing);
    if (mismatch) {
      throw new DerivationArithmeticMismatchException(mismatch);
    }

    // Feature 008 — 'none' transfer-type safety: an applicant with no salary
    // transfer is higher-risk. Allow only when explicitly priced (rate band
    // for 'none' present) OR backed by collateral.
    //
    // Payslip programs only: a no-payslip applicant is never asked about a transfer and
    // match-gate.ts never applies the list there, so the admin form no longer shows it on
    // one — refusing a save over it would name a field the operator cannot see.
    if (
      dto.programType !== 'income_surrogate' &&
      dto.eligibility.acceptedTransferTypes?.includes('none')
    ) {
      const hasNoneRate =
        dto.pricing.rateByTransferType != null &&
        Object.prototype.hasOwnProperty.call(dto.pricing.rateByTransferType, 'none');
      const requiresCollateral = dto.eligibility.requiresCollateral === true;
      if (!hasNoneRate && !requiresCollateral) {
        throw new NoneTransferUnsafeException();
      }
    }

    // The N-axis grids, all five of them, against the same fact registry the income rule is
    // held to. Runs BEFORE the enumeration sweep for the reason `validateRanges` does: a grid
    // whose axis names no fact would otherwise save and then quote its `onNoMatch` at every
    // applicant, which reads as "this bank has no price" rather than as a table to fix.
    //
    // Each states its OWN value kind, and the share is not `'ratePercent'`: that kind allows
    // up to 999.9999, while `ltvCeilingFor` answers `null` above 100 — so a financed share
    // typed as a rate would save cleanly, render correctly and then cap NOTHING.
    const gridRegistry = await this.enums.surrogateFactRegistry();
    const grids = [
      [dto.pricing?.rateByFact, 'pricing.rateByFact', 'ratePercent'],
      [dto.pricing?.interestFreeYearsByFact, 'pricing.interestFreeYearsByFact', 'years'],
      [dto.tenor?.maxMonthsByFact, 'tenor.maxMonthsByFact', 'months'],
      [dto.tenor?.minMonthsByFact, 'tenor.minMonthsByFact', 'months'],
      [dto.tenor?.maxVehicleAgeYearsByFact, 'tenor.maxVehicleAgeYearsByFact', 'years'],
      [dto.tenor?.maxCarAgeAtEndYearsByFact, 'tenor.maxCarAgeAtEndYearsByFact', 'years'],
      [dto.loanLimits?.ltvCeilingByFact, 'loanLimits.ltvCeilingByFact', 'sharePercent'],
      [dto.loanLimits?.minAmountByFact, 'loanLimits.minAmountByFact', 'amountEGP'],
      // Comprehensive cover on the car, a percent of the car's PRICE per policy year.
      // `'sharePercent'` and not `'ratePercent'` for the reason the financed share above is:
      // this is a share of a price, and a 999.9999 ceiling would accept a premium nobody can
      // check by eye onto a figure a customer is shown.
      [dto.fees?.carInsuranceRateByFact, 'fees.carInsuranceRateByFact', 'sharePercent'],
    ] as const;
    // The option codes of every axis a grid names, looked up ONCE. Needed for the
    // unknown-key check: a mistyped option code saves cleanly and then matches nobody.
    const gridOptionCodes: Record<string, readonly string[]> = {};
    for (const [config] of grids) {
      for (const axis of config?.axes ?? []) {
        const factKey = axis?.factKey;
        if (typeof factKey !== 'string' || factKey in gridOptionCodes) continue;
        const questionCode = gridRegistry.find((f) => f.key === factKey)?.questionCode;
        if (questionCode === undefined) continue;
        gridOptionCodes[factKey] = await this.enums.questionOptionCodes(questionCode);
      }
    }
    for (const [config, fieldPath, valueKind] of grids) {
      if (config === undefined) continue;
      const violation = validateFactGrid({
        config,
        fieldPath,
        valueKind,
        registry: gridRegistry,
        optionCodesByFact: gridOptionCodes,
      });
      if (violation) throw new FactGridInvalidException(violation);
    }

    // FR-010 / FR-010c — enumeration key validation.
    const ctx: ValidationContext = {
      isActiveMember: (type, key) => this.enums.isActiveMember(type, key),
      isDeprecatedMember: (type, key) => this.enums.isDeprecatedMember(type, key),
    };
    const result = await validateAgainstRegistry(dto, ctx);
    if (result.unknownKey) {
      const active = await this.enums.getActiveMembers(result.unknownKey.enumerationType);
      throw new UnknownEnumerationKeyException({
        enumerationType: result.unknownKey.enumerationType,
        offendingKey: result.unknownKey.key,
        activeMembers: active.map((m) => m.key),
      });
    }
    if (result.deprecatedKey) {
      throw new DeprecatedEnumerationKeyException({
        enumerationType: result.deprecatedKey.enumerationType,
        deprecatedKey: result.deprecatedKey.key,
      });
    }
  }

  /**
   * ONE program per catalog name, per loan type, per bank. Two programs a bank sells under one
   * name quote side by side under one title, and nothing on the card says which is which —
   * almost always an operator who pressed Add twice. The sheet seed opts out
   * (`allowSharedName`): a few banks really do print two products under one name.
   */
  private async assertNameFreeAtBank(args: {
    bankId: string | null;
    bankName: string;
    productCategory: string;
    programNameKey: string;
    /** v37.1.0 — a bank may keep a new-car and a used-car program under one name. */
    carCondition: string | null;
    exceptProgramCode?: string;
  }): Promise<void> {
    const { carCondition, ...where } = args;
    const others = await this.repo.findSameNameAtBank(where);
    const coexists = (other: string | null): boolean =>
      args.productCategory === 'car' &&
      (carCondition === 'new' || carCondition === 'used') &&
      (other === 'new' || other === 'used') &&
      other !== carCondition;
    const taken = others.find((o) => !coexists(o.carCondition ?? null)) ?? null;
    if (taken !== null) {
      throw new BankProgramNameTakenException({
        programNameKey: args.programNameKey,
        productCategory: args.productCategory,
        existingProgramCode: taken.programCode,
      });
    }
  }

  /**
   * `programNameKey` MUST name a live member of the `program_name` catalog
   * (Program catalog → Programs) AND that name must be assigned to the loan
   * category the program is being saved under (Program catalog → Loan
   * categories). Kept out of `validateAgainstRegistry` on purpose: that helper
   * collapses every miss into the generic `UNKNOWN_ENUMERATION_KEY`, and these
   * deserve their own codes so the admin form can point at the right page.
   *
   * Check order is deliberate: unknown and deprecated both win over
   * not-in-category. Telling an operator a name "isn't offered under Mortgage"
   * when the name no longer exists at all sends them to the wrong screen.
   */
  private async assertProgramNameKey(
    programNameKey: string,
    productCategory: string,
    opts: { skipProgramNameCategoryCheck?: boolean } = {},
  ): Promise<void> {
    if (await this.enums.isActiveMember('program_name', programNameKey)) {
      // Grandfathered: the pair is unchanged, so this save is not MOVING the
      // program into an unassigned pair — it is editing a rate or a fee on a
      // program that already sits there. Blocking it would mean an operator's
      // catalog edit silently freezes unrelated programs (`update()` is a
      // full-replacement PUT, so every save re-runs every check).
      if (opts.skipProgramNameCategoryCheck) return;
      const assigned = await this.enums.memberCategories('program_name', programNameKey);
      if (!(assigned as readonly string[]).includes(productCategory)) {
        throw new ProgramNameKeyNotInCategoryException({
          programNameKey,
          productCategory,
          assignedCategories: [...assigned],
        });
      }
      return;
    }
    if (await this.enums.isDeprecatedMember('program_name', programNameKey)) {
      throw new DeprecatedEnumerationKeyException({
        enumerationType: 'program_name',
        deprecatedKey: programNameKey,
      });
    }
    const active = await this.enums.getActiveMembers('program_name');
    throw new ProgramNameKeyUnknownException({
      programNameKey,
      activeKeys: active.map((m) => m.key),
    });
  }

  /**
   * ONE catalog program name states ONE income proof, and every surrogate program
   * filed under it reads that one. A bank wanting a different proof is selling a
   * different product and needs a different name; what a bank may change is the
   * FIGURES.
   *
   * Scoped to `income_surrogate` deliberately. A payslip program is quoted off the
   * salary the applicant declared and reaches the rule only when there is none, so
   * holding it to the name's proof would reject saves no quote depends on — and the
   * catalog is full of names carrying both kinds (`doctor` has two surrogate programs
   * and one payslip car program).
   *
   * Two ways to fail, and they send the operator to different screens: the name says
   * nothing yet (fix the catalog) or it says something else (fix one of the two).
   */
  /**
   * A no-payslip program cannot GO LIVE unless its catalog name states the proof it reads.
   *
   * The save-time check (`assertIncomeProofMatchesName`) deliberately grandfathers an
   * unchanged (name, proof) pair, because `update()` is a full-replacement PUT and refusing
   * it would make the fixing save the failing save — a program that predates the rule would
   * be frozen out of every edit, including the one that would fix it. That mercy is right
   * for an edit and wrong for a customer: whatever an operator is allowed to keep working
   * on, a program quoting to the public must actually have a table behind it.
   *
   * So the same two refusals are checked again here, where nothing is grandfathered. Same
   * codes, deliberately — the operator's problem and its fix are identical, and a second
   * error code for one sentence is a second thing to translate and keep in step (A25).
   *
   * ON the way on only. Switching a program OFF is never refused, for the same reason
   * FR-034 gives above: the off-switch is how an operator responds to a problem.
   */
  private async assertActivatable(existing: {
    programType: string;
    programNameKey: string | null;
    incomeAssumption: unknown;
  }): Promise<void> {
    // A payslip program consults no proof, so its name states none and none is required.
    if (existing.programType !== 'income_surrogate') return;

    // No name at all is the same problem one step earlier, and the same sentence answers
    // it: there is nothing stating what this program reads its income from.
    const programNameKey = existing.programNameKey;
    if (programNameKey === null) {
      throw new ProgramNameIncomeProofMissingException({ programNameKey: '' });
    }

    const catalogRule = await this.catalogIncomeRuleFor(programNameKey);
    if (catalogRule === undefined) {
      throw new ProgramNameIncomeProofMissingException({ programNameKey });
    }
    const strategy = normalizeIncomeAssumption(
      existing.incomeAssumption as IncomeAssumptionConfig,
    )?.strategy;
    if (strategy === undefined || catalogRule.strategy !== strategy) {
      throw new ProgramNameIncomeProofMismatchException({
        programNameKey,
        expected: catalogRule.strategy,
        got: strategy ?? 'none',
      });
    }
  }

  private async assertIncomeProofMatchesName(args: {
    programNameKey: string;
    programType: BankProgramType;
    strategy: string;
    storedIncomeProof?: string;
  }): Promise<void> {
    if (args.programType !== 'income_surrogate') return;
    // Grandfathered: this save changes neither the name nor the proof, so it is not
    // MOVING the program onto a proof it may not read — it is editing a rate or a fee
    // on a program that already reads it. `update()` is a full-replacement PUT, so
    // every save re-runs every check, and without this a program that predates the
    // rule would be frozen out of every edit including the one that would fix it.
    if (args.storedIncomeProof === args.strategy) return;

    const catalogRule = await this.catalogIncomeRuleFor(args.programNameKey);
    if (catalogRule === undefined) {
      throw new ProgramNameIncomeProofMissingException({ programNameKey: args.programNameKey });
    }
    if (catalogRule.strategy !== args.strategy) {
      throw new ProgramNameIncomeProofMismatchException({
        programNameKey: args.programNameKey,
        expected: catalogRule.strategy,
        got: args.strategy,
      });
    }
  }

  /**
   * Which CLASSES a `factParentTable` step has no figure for — warning only, never a refusal.
   *
   * A `factParentTable` crosses from the value the customer picks (one of hundreds of
   * compounds) to the short list the bank states figures against (six classes). An applicant
   * whose class has no row gets `no_matching_row`, and that reason is FATAL — it stops the
   * rule rather than skipping the step — so the program is listed and quotes nothing. Until
   * now nothing said so before a real customer hit it: `incomeRuleReadWarnings` only ever
   * looked at the LEGACY root-level `keyTable` keyed by `KEY_TABLE_REGISTRY`, which covers
   * `byProfessorRank` and `byMilitaryGrade` and no product-template rule at all.
   *
   * Deliberately NOT in `income-rule.validator.ts`. Its comment on parent keys is right and
   * unchanged: refusing on a class list that has moved would refuse a save that a lookup fix
   * on another screen makes valid. This is the other half of that decision — say it, do not
   * block on it.
   *
   * The denominator is `parentAxisType`, the axis the option list DECLARES, not the classes
   * some option happens to be filed under. That distinction is the whole point: the classes
   * with nothing in them yet are exactly the ones a bank has no reason to have noticed.
   *
   * Both registry reads are 60 s-cached, so a program with two such steps costs no query.
   */
  private async classCoverageWarnings(
    rule: IncomeAssumptionConfig,
    programCode: string,
  ): Promise<Array<{ code: string; meta?: Record<string, unknown> }>> {
    const steps = (rule.steps ?? []).filter((step) => step.op === 'factParentTable');
    if (steps.length === 0) return [];

    const out: Array<{ code: string; meta?: Record<string, unknown> }> = [];
    const facts = await this.enums.getActiveMembers('surrogate_fact');
    const params = rule.stepParams ?? {};

    for (const step of steps) {
      if (!step.fact) continue;
      const bound = facts.find((f) => f.key === step.fact)?.boundQuestion;
      const parentType = bound?.parentAxisType ?? bound?.parentEnumerationType;
      if (!parentType) continue;

      const table = params[step.id]?.keyTable ?? [];
      // An UNCONFIGURED step is not a coverage problem: the bank has declined this
      // derivation, `factParentTable` answers `rule_unconfigured`, and that reason IS
      // skippable. Warning here would nag every bank about a step it never opted into.
      if (table.length === 0) continue;

      const stated = new Set(table.map((row) => row.key));
      const expected = (
        await this.enums.getActiveMembers(
          parentType as Parameters<PlatformEnumerationsRepository['getActiveMembers']>[0],
        )
      ).map((m) => m.key);
      const missing = expected.filter((key) => !stated.has(key));
      if (missing.length === 0) continue;

      out.push({
        code: ERROR_CODES.INCOME_RULE_CLASS_ROW_MISSING,
        meta: {
          programCode,
          stepId: step.id,
          fact: step.fact,
          parentType,
          missing,
          have: expected.length - missing.length,
          expected: expected.length,
        },
      });
    }
    return out;
  }

  /**
   * The typed 422 for anything the cap validators refuse.
   *
   * One builder rather than the spread block written out at each call site: the three
   * optional meta fields are what the SCREEN reads to point at the offending row, and a site
   * that forgot one would leave the operator a refusal with nothing to act on.
   */
  private maxLoanByFactException(violation: MaxLoanByFactViolation): MaxLoanByFactInvalidException {
    return new MaxLoanByFactInvalidException({
      reason: violation.reason,
      ...(violation.index !== undefined ? { index: violation.index } : {}),
      ...(violation.detail !== undefined ? { detail: violation.detail } : {}),
      ...(violation.allowed !== undefined ? { allowed: violation.allowed } : {}),
    });
  }

  /**
   * The maximum-loan grid the product behind this catalog name declares, or `undefined`
   * when this program stores no table, there is no product, or the product declares none.
   *
   * Two hops (name → product → blueprint) because the link is `programNameKey`, which is
   * what a bank program stores. The SECOND read is skipped whenever the product key is
   * itself a blueprint key — which it is on every seeded row, since `seedProductKey` writes
   * it verbatim — so the extra query is paid only by a product an operator renamed, where
   * `templateSpec.blueprintKey` is the only thing that still says which grid it is.
   */
  private async productCapShapeFor(
    table: MaxLoanByFactConfig | undefined,
    programNameKey: string | null,
  ): Promise<BlueprintCap | undefined> {
    // A program that stores no cap table has nothing to measure against a grid, and the
    // reads below are not free: most programs store none, so resolving the product for them
    // would put a query on every save that could never change an answer.
    if (table === undefined) return undefined;
    if (programNameKey === null) return undefined;
    const name = await this.enums.findProgramName(programNameKey);
    const productKey = name?.surrogateProductKey ?? null;
    if (productKey === null) return undefined;
    const direct = capShapeOf(productKey);
    if (direct !== undefined) return direct;
    const product = await this.enums.findSurrogateProduct(productKey);
    return capShapeOf(productKey, product?.templateSpec?.blueprintKey ?? null);
  }

  /**
   * Does this program's cap table cover the grid its product declares?
   *
   * The warning the validator's own header has promised since the cap shipped ("the admin
   * surfaces the gap as a warning on the program screen") and which did not exist. An empty
   * cell is not a refusal — a partial table is a legitimate state, which is what `onNoMatch`
   * is for — but nothing said so before a real customer met it, and what that customer gets
   * is either the program's whole maximum or a refusal, neither of which anybody decided
   * about that cell.
   *
   * SKIPPED ENTIRELY for a program that stores no table, and that is load-bearing rather
   * than tidy: three of the four banks selling the compound guarantee publish no unit-type
   * cap at all, so warning on an absent table would nag EGB, FABMISR and CAE forever about
   * a policy their sheets do not have. A bank that has stated no cap has not left a gap in
   * one.
   *
   * The axes are not re-checked here — `validateCapAgainstProduct` refuses a mismatched one
   * at save — but a table stored before that check existed can still disagree, and the diff
   * reads it as every cell missing, which is the honest answer for a grid the program is not
   * keyed by.
   */
  private capCoverageWarnings(
    config: MaxLoanByFactConfig | undefined,
    shape: BlueprintCap | undefined,
    programCode: string,
  ): Array<{ code: string; meta?: Record<string, unknown> }> {
    if (config === undefined || shape === undefined) return [];
    if (config.rows.length === 0) return [];
    const diff = capGridDiff(config, shape);
    if (diff.missing.length === 0 && diff.undeclared.length === 0) return [];
    return [
      {
        code: ERROR_CODES.MAX_LOAN_BY_FACT_CELLS_MISSING,
        meta: {
          programCode,
          factKey: shape.factKey,
          ...(shape.columnFactKey !== undefined ? { columnFactKey: shape.columnFactKey } : {}),
          missing: diff.missing,
          // The other half of one misalignment: a mistyped key empties a declared cell AND
          // leaves a row keying nothing. Reported beside it so the screen can say which row
          // to retype rather than only which cell is blank.
          undeclared: diff.undeclared,
          have: diff.have,
          expected: diff.expected,
        },
      },
    ];
  }

  /** One name's catalog rule, or `undefined` when the name states none. */
  private async catalogIncomeRuleFor(
    programNameKey: string,
  ): Promise<IncomeAssumptionConfig | undefined> {
    return catalogRuleOf(await this.catalogResolutionFor(programNameKey));
  }

  /**
   * The catalog name's whole resolution — its rule AND the product it is read from. The save
   * path wants both from one read (see `runCrossConfigChecks`'s `catalogResolution`).
   */
  private async catalogResolutionFor(
    programNameKey: string,
  ): Promise<CatalogRuleResolution | undefined> {
    return (await this.enums.programNameIncomeRules()).get(programNameKey);
  }

  // --- Feature 011 — income-rule plumbing ---------------------------------

  /**
   * Registry lookups for the rule validator. Injected rather than imported into the
   * validator so that module stays pure and the rule-CHECK endpoint (US3) can
   * validate an unsaved draft through the same code path.
   */
  private incomeRuleContext(): IncomeRuleValidationContext {
    return {
      isActiveMember: (type, key) =>
        this.enums.isActiveMember(type as Parameters<typeof this.enums.isActiveMember>[0], key),
      activeMembers: async (type) => {
        const members = await this.enums.getActiveMembers(
          type as Parameters<typeof this.enums.getActiveMembers>[0],
        );
        return members.map((m) => m.key);
      },
      surrogateFacts: () => this.enums.surrogateFactRegistry(),
      questionOptionCodes: (questionCode) => this.enums.questionOptionCodes(questionCode),
    };
  }

  /**
   * What actually gets persisted for `incomeAssumption`.
   *
   * Two steps, in this order and for different reasons:
   *
   *   1. `stripForeignMethodConfig` — drop configuration belonging to a method other
   *      than the selected one (FR-011), so the stored blob says what the form shows.
   *      It deliberately declines to strip when the save carries NO canonical shape
   *      for the selected method, which is the mis-typed-seed case: three seeded
   *      programs hold a legacy table under a type that hides it, and stripping
   *      would destroy them on the first unrelated save.
   *   2. `normalizeIncomeAssumption` — write the CANONICAL shape (FR-014), so the
   *      legacy shapes converge to one truth as programs are saved, without a
   *      migration and without the engine keeping two readers.
   *   3. `stripCatalogStructure` — the catalog's own half of a product rule never
   *      reaches the program row; see the note at the call.
   *   4. `stripInheritedAmounts` — a program on CATALOG amounts stores none of its
   *      own. Without this the screen's pre-filled copy would be persisted, and the
   *      program would keep quoting those figures after the catalog moved: the
   *      inheritance would be a one-time copy wearing the label of a link.
   * ONE WAY PER BANK PROGRAM is NOT enforced here, and the choice is deliberate. A strip at
   * this stage cannot coexist with `PROGRAM_INCOME_WAY_CONFLICT`: this function produces the
   * object `runCrossConfigChecks` validates, so anything it removed would be gone before the
   * validator could refuse it — measured, not reasoned about (the refusal answered 200 until
   * the strip was taken back out). Given the two, the REFUSAL is the one to keep: it names the
   * boxes and lets the operator decide, where a silent strip destroys figures a bank typed and
   * says nothing. The screen deletes them, on a confirmation that names them; the server
   * refuses anything left over, so no orphan can be stored either way.
   */
  private persistableIncomeAssumption(
    dto: CreateBankProgramDto | UpdateBankProgramDto,
  ): IncomeAssumptionConfig {
    const stripped = stripForeignMethodConfig(
      dto.incomeAssumption as unknown as IncomeAssumptionConfig,
    );
    // 4. `stripCatalogStructure` — a product rule's steps / gates / output belong to the
    //    catalog NAME. The wizard posts back the merged object it was rendering, which is
    //    right for the screen and wrong to keep: stored, the link becomes a one-time copy
    //    and the bank keeps running a pipeline the catalog has since changed.
    return stripCatalogStructure(stripInheritedAmounts(normalizeIncomeAssumption(stripped)));
  }

  /**
   * FR-001 edge case + FR-013 — reported, never a rejection.
   *
   * Async since the class-coverage half needs the registry. It shares ONE derivation with
   * `incomeRuleReadWarnings` so the operator hears the same sentence at the moment they save
   * and again when they come back — leaving the screen must not lose it.
   */
  private async incomeRuleWarnings(args: {
    dto: CreateBankProgramDto | UpdateBankProgramDto;
    persisted: IncomeAssumptionConfig;
    /** The rule as the ENGINE sees it — the bank's figures under the catalog's structure. */
    effective?: IncomeAssumptionConfig;
    programCode?: string;
  }): Promise<Array<{ code: string; meta?: Record<string, unknown> }>> {
    const warnings = collectIncomeRuleWarnings({
      config: args.persisted,
      programType: args.dto.programType,
      productCategory: args.dto.productCategory,
      programRequiredDocuments: args.dto.requiredDocuments ?? [],
    }).map(toWarningPayload);

    if (args.effective && args.programCode) {
      warnings.push(...(await this.classCoverageWarnings(args.effective, args.programCode)));
      // The cap is a PROGRAM setting, not part of the rule, so it is read off the DTO rather
      // than off the merged rule beside it. Same derivation as the read path, so leaving the
      // screen does not lose the sentence.
      const capTable = args.dto.loanLimits.maxLoanByFact;
      warnings.push(
        ...this.capCoverageWarnings(
          capTable,
          await this.productCapShapeFor(capTable, args.dto.programNameKey ?? null),
          args.programCode,
        ),
      );
    }
    return warnings;
  }

  // --- Response mapping ---------------------------------------------------

  private toResponse(
    program: Awaited<ReturnType<BankProgramRepository['create']>>,
    deprecatedKeys: DeprecatedKeyDescriptor[],
    extra: {
      warnings?: Array<{ code: string; meta?: Record<string, unknown> }>;
      deactivatedByEstimate?: boolean;
      /**
       * The product's rate, for the screens that read this program back. Passed in rather
       * than looked up here because this mapper is sync and is called inside a transaction
       * on three of its five paths; the READ that renders a price is the one that fetches it.
       */
      productRate?: RateDefaults | null;
      /** The product's I-Score tiers, on exactly the terms `productRate` above is passed. */
      productIScoreTiers?: IScoreTiers | null;
      platformIScoreTiers?: IScoreTiers | null;
    } = {},
  ): BankProgramResponseDto {
    return {
      id: program.id,
      programCode: program.programCode,
      friendlyName: program.friendlyName,
      friendlyNameAr: program.friendlyNameAr ?? null,
      programNameKey: program.programNameKey ?? null,
      bankName: program.bankName,
      programType: program.programType as BankProgramResponseDto['programType'],
      productCategory: program.productCategory,
      active: program.active,
      isShariaCompliant: program.isShariaCompliant,
      version: program.version,
      // NORMALISED through the engine's own reader, never handed out raw. The stored column
      // is a nullable string and every value that is not `'product'` — NULL included — means
      // "this bank's own"; resolving that here is what stops a client inventing a third
      // reading of it. The field must be present on the wire: this form saves by full
      // replacement and posts the value back, so an absent one reads as `'own'` and detaches
      // the program from the product's plans on a save that changed nothing else.
      plansSource: plansSourceOf(program.plansSource),
      dbrSource: dbrSourceOf(program.dbrSource),
      carCondition: (program.carCondition ?? null) as CarCondition | null,
      cases: casesToWire(program.cases),
      operatorNotes: program.operatorNotes ?? null,
      operatorTips: program.operatorTips,
      requiredDocuments: program.requiredDocuments,
      optionalDocuments: program.optionalDocuments,
      tenor: program.tenor as Record<string, unknown>,
      loanLimits: program.loanLimits as Record<string, unknown>,
      pricing: program.pricing as Record<string, unknown>,
      eligibility: program.eligibility as Record<string, unknown>,
      performanceCriteria: (program.performanceCriteria as Record<string, unknown>) ?? null,
      // FR-014 — the admin form NEVER sees a legacy blob. Normalizing on the way out
      // (as well as on the way in) means a program written before this feature opens
      // in the new editors correctly without having been re-saved first; without it
      // the form would render an empty table over a rule that is really there, and
      // the next save would persist that emptiness.
      incomeAssumption: normalizeIncomeAssumption(
        program.incomeAssumption as unknown as IncomeAssumptionConfig,
      ) as unknown as Record<string, unknown>,
      fees: program.fees as Record<string, unknown>,
      valueSources: (program.valueSources ?? {}) as Record<string, 'team_estimated'>,
      // Beside `pricing` and never merged into it — see the field's own doc. Absent when the
      // caller did not look it up, which is every write path: a save already knows what it
      // sent, and the screens that render a price are reads.
      ...(extra.productRate === undefined ? {} : { productRate: extra.productRate }),
      ...(extra.productIScoreTiers === undefined
        ? {}
        : { productIScoreTiers: extra.productIScoreTiers }),
      ...(extra.platformIScoreTiers === undefined
        ? {}
        : { platformIScoreTiers: extra.platformIScoreTiers }),
      deprecatedKeys,
      warnings: extra.warnings ?? [],
      ...(extra.deactivatedByEstimate ? { deactivatedByEstimate: true } : {}),
      createdAt: program.createdAt.toISOString(),
      updatedAt: program.updatedAt.toISOString(),
    };
  }

  // --- LIST (US2) ----------------------------------------------------------

  async list(query: ListBankProgramsQuery): Promise<{
    rows: BankProgramListRowDto[];
    pagination: { page: number; pageSize: number; totalCount: number };
  }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const { rows, totalCount } = await this.repo.findManyPaged({
      page,
      pageSize,
      search: query.search,
      bankName: query.bankName,
      active: query.active,
      productCategory: query.productCategory,
      programNameKey: query.programNameKey,
      isShariaCompliant: query.isShariaCompliant,
      acceptedEmploymentType: query.employmentType,
    });

    // Every catalog name's resolution, read ONCE for the page rather than per row: the rate
    // column is resolved through the product for any programme that states none of its own,
    // and a lookup inside the map below would be a query per row.
    const catalogRules = await this.enums.programNameIncomeRules();

    // Compute deprecated-key count per row in parallel.
    const enriched = await Promise.all(
      rows.map(async (r) => {
        const deprecatedKeyCount = await this.countDeprecatedKeys(r);
        // RESOLVED, not raw: since the wizard stopped asking for a rate, a raw read would
        // print an empty rate column for every programme priced by its product. The same
        // function the engine prices with, so the list and the quote cannot disagree.
        const pricing = effectiveRate(
          r.pricing as unknown as StoredPricing | undefined,
          r.programNameKey === null ? undefined : catalogRateOf(catalogRules.get(r.programNameKey)),
        ) as
          | {
              isVariableRate?: boolean;
              baseRatePercent?: string;
              currentEffectiveRatePercent?: string;
            }
          | undefined;
        return {
          id: r.id,
          programCode: r.programCode,
          friendlyName: r.friendlyName,
          programNameKey: r.programNameKey ?? null,
          bankName: r.bankName,
          productCategory: r.productCategory,
          programType: r.programType as BankProgramListRowDto['programType'],
          active: r.active,
          isShariaCompliant: r.isShariaCompliant,
          baseRatePercent: pricing?.baseRatePercent ?? null,
          currentEffectiveRatePercent: pricing?.currentEffectiveRatePercent ?? null,
          deprecatedKeyCount,
          version: r.version,
          updatedAt: r.updatedAt.toISOString(),
        } satisfies BankProgramListRowDto;
      }),
    );

    return {
      rows: enriched,
      pagination: { page, pageSize, totalCount },
    };
  }

  // --- FIND ONE (US2) ------------------------------------------------------

  async findOne(programCode: string): Promise<BankProgramResponseDto> {
    const program = await this.repo.findByProgramCode(programCode);
    if (!program) {
      throw new BankProgramNotFoundException({ programCode });
    }
    const deprecatedKeys = await this.collectDeprecatedKeys(program);
    // FR-021 — reported on the READ, not only after a save: a rule that has gone
    // stale did so because someone edited the REGISTRY, on a different screen,
    // possibly months ago. The admin has to see it when they open the program,
    // before a customer meets it.
    const warnings = await this.incomeRuleReadWarnings(program);
    // What this programme is PRICED at, for the detail screen: its own rate when it states
    // one, and otherwise the product's, which is where every programme created since the
    // wizard's rate card was deleted gets its price. Read here rather than merged into
    // `pricing`, which the form posts back.
    // The I-Score tiers ride beside it for the same reason: a programme that states no table
    // of its own is scored on the product's, and the detail screen has to say so rather than
    // print "none" over a table the engine is applying. One resolution serves both.
    const catalog =
      program.programNameKey === null
        ? undefined
        : await this.catalogResolutionFor(program.programNameKey);
    const productRate = catalogRateOf(catalog) ?? null;
    const productIScoreTiers = catalogIScoreOf(catalog) ?? null;
    // The shared table — the I-Score classes on Manage values — is the last fallback, and the
    // screens need it for the same reason as the product's: a program that states nothing is
    // scored on it, and "none" would be a lie.
    const platformIScoreTiers = (await this.enums.platformIScoreTiers()) ?? null;
    return this.toResponse(program, deprecatedKeys, {
      warnings,
      productRate,
      productIScoreTiers,
      platformIScoreTiers,
    });
  }

  /**
   * Warnings a plain READ of one program can raise about its income rule.
   *
   * Two kinds, both non-blocking:
   *
   *   - the rule is configured but this program's type/category hides it (FR-001
   *     edge case) — the same check the save path runs, repeated here so the
   *     condition is visible without editing anything;
   *   - `dead_registry_key`: a saved `keyTable` row names a key the registry no
   *     longer carries (FR-021 edge case). This one lives HERE rather than in the
   *     questionnaire's publish warnings because it is per-program and its fix is
   *     per-program: open this program, re-pick that row.
   */
  private async incomeRuleReadWarnings(
    program: Awaited<ReturnType<BankProgramRepository['create']>>,
  ): Promise<Array<{ code: string; meta?: Record<string, unknown> }>> {
    const rule = normalizeIncomeAssumption(
      program.incomeAssumption as unknown as IncomeAssumptionConfig,
    );
    const warnings = collectIncomeRuleWarnings({
      config: rule,
      programType: program.programType,
      productCategory: program.productCategory,
      programRequiredDocuments: program.requiredDocuments,
    }).map(toWarningPayload);

    // A product-template rule's figures live in `stepParams` and its STRUCTURE on the catalog
    // name, so the stored blob alone has no `steps` to walk. Merged here exactly as the
    // engine merges it.
    warnings.push(
      ...(await this.classCoverageWarnings(
        effectiveIncomeRule(
          rule,
          // A legacy program with no catalog name has no structure to merge, and its rule
          // cannot be a pipeline — the coverage walk then finds no steps and returns nothing.
          program.programNameKey === null
            ? undefined
            : await this.catalogIncomeRuleFor(program.programNameKey),
        ),
        program.programCode,
      )),
    );

    // The cap's coverage, from the same derivation the save path runs. Read off the stored
    // `loanLimits` blob — the cap belongs to the program, so unlike the rule there is no
    // catalog structure to merge in first.
    const capTable = storedMaxLoanByFact(program.loanLimits);
    warnings.push(
      ...this.capCoverageWarnings(
        capTable,
        await this.productCapShapeFor(capTable, program.programNameKey ?? null),
        program.programCode,
      ),
    );

    const registry =
      KEY_TABLE_REGISTRY[rule.strategy as (typeof KEY_TABLE_STRATEGIES)[number]] ?? null;
    if (registry === null || !rule.keyTable?.length) return warnings;

    const active = new Set(
      (
        await this.enums.getActiveMembers(
          registry as Parameters<PlatformEnumerationsRepository['getActiveMembers']>[0],
        )
      ).map((m) => m.key),
    );
    for (const row of rule.keyTable) {
      if (active.has(row.key)) continue;
      warnings.push({
        code: ERROR_CODES.SURROGATE_FACT_BINDING_MISSING,
        meta: {
          reason: 'dead_registry_key',
          programCode: program.programCode,
          registry,
          key: row.key,
        },
      });
    }
    return warnings;
  }

  // --- UPDATE (US3) --------------------------------------------------------

  /**
   * Feature 013 — every check `update()` runs before it writes, and nothing else: no write, no
   * audit, no version bump. The Loan Engine's "try an answer" prices an UNSAVED draft, and a
   * preview that priced a table the save would refuse would be advertising a figure that can
   * never exist. One helper (`crossCheckUpdate`) feeds both, so the two cannot drift.
   */
  async validateDraft(programCode: string, dto: UpdateBankProgramDto): Promise<void> {
    if (!(await this.enums.isAvailable())) {
      throw new EnumerationRegistryUnavailableException();
    }
    const existing = await this.repo.findByProgramCode(programCode);
    if (!existing) throw new BankProgramNotFoundException({ programCode });
    await this.crossCheckUpdate(existing, dto);
  }

  /** The cross-config checks of an update, with the options `update()` has always passed. */
  private async crossCheckUpdate(
    existing: NonNullable<Awaited<ReturnType<BankProgramRepository['findByProgramCode']>>>,
    dto: UpdateBankProgramDto,
  ): Promise<{
    catalogResolution: Awaited<ReturnType<BankProgramsService['catalogResolutionFor']>>;
    persistedRule: ReturnType<BankProgramsService['persistableIncomeAssumption']>;
  }> {
    const catalogResolution = await this.catalogResolutionFor(
      dto.programNameKey ?? existing.programNameKey,
    );
    const persistedRule = this.persistableIncomeAssumption(dto);
    await this.runCrossConfigChecks(dto, {
      skipProgramNameCategoryCheck:
        dto.programNameKey === existing.programNameKey &&
        dto.productCategory === existing.productCategory,
      incomeAssumption: persistedRule,
      catalogResolution,
      // The proof this program already reads under this same name. Handed over only
      // when the NAME is unchanged: moving a program to another name is exactly the
      // case the proof check exists for, and a stored proof carried across that move
      // would wave it through.
      ...(dto.programNameKey === existing.programNameKey
        ? {
            storedIncomeProof: normalizeIncomeAssumption(
              existing.incomeAssumption as unknown as IncomeAssumptionConfig,
            ).strategy,
          }
        : {}),
    });
    return { catalogResolution, persistedRule };
  }

  async update(
    programCode: string,
    dto: UpdateBankProgramDto,
    actor: { id: string; sourceIp: string | null },
    opts: NameAtBankOptions = {},
  ): Promise<BankProgramResponseDto> {
    if (!(await this.enums.isAvailable())) {
      throw new EnumerationRegistryUnavailableException();
    }

    // Fetched BEFORE the cross-config pass so the catalog-assignment check can
    // be skipped when the (name, category) pair is untouched — see
    // `assertProgramNameKey`. The rule is "you may not MOVE a program into an
    // unassigned pair", not "you may not save one that is already there".
    const existing = await this.repo.findByProgramCode(programCode);
    if (!existing) {
      throw new BankProgramNotFoundException({ programCode });
    }
    // Same posture as the catalog-assignment check: only a program MOVED onto a name the bank
    // already sells is refused. A pair that predates the rule keeps saving untouched.
    const bankId = dto.bankId ?? existing.bankId;
    if (
      !opts.allowSharedName &&
      (dto.programNameKey !== existing.programNameKey ||
        dto.productCategory !== existing.productCategory ||
        bankId !== existing.bankId ||
        carConditionFor(dto.productCategory, dto.carCondition) !== (existing.carCondition ?? null))
    ) {
      await this.assertNameFreeAtBank({
        bankId,
        bankName: dto.bankName,
        productCategory: dto.productCategory,
        programNameKey: dto.programNameKey,
        carCondition: carConditionFor(dto.productCategory, dto.carCondition),
        exceptProgramCode: existing.programCode,
      });
    }
    // The debt burden FIRST (v37.7.0), so the checks below validate the caps as stored.
    const dbrSource = await this.applyDbrSource(dto);
    const { catalogResolution, persistedRule } = await this.crossCheckUpdate(existing, dto);
    const catalogRule = catalogRuleOf(catalogResolution);

    const warnings = await this.incomeRuleWarnings({
      dto,
      persisted: persistedRule,
      effective: effectiveIncomeRule(persistedRule, catalogRule),
      programCode: existing.programCode,
    });

    // Feature 011 — the value-source markers (FR-032 … FR-035).
    //
    // Validated against the INCOMING configuration, not the stored one: the admin
    // marks a number in the same save that introduces it, and checking against the
    // database would reject the first marker on every new field.
    const markerConfig = { ...dto, incomeAssumption: persistedRule };
    // The STORED configuration is passed too, so a marker whose row this save deletes
    // is recognised as stale rather than unknown. Without it the rejection below fired
    // first and `pruneValueSources` could never run — the admin was left with a marker
    // whose control had disappeared with its row, and a program that would never save
    // again.
    throwOnValueSourceViolation(
      validateValueSources(dto.valueSources, markerConfig, {
        // NORMALIZED, because that is the shape the admin form was given (`toResponse`
        // normalizes on the way out) and therefore the shape its marker paths address.
        previousConfig: {
          ...(existing as unknown as MarkableProgramConfig),
          incomeAssumption: normalizeIncomeAssumption(
            existing.incomeAssumption as unknown as IncomeAssumptionConfig,
          ),
        },
      }),
    );
    // ABSENT means "leave the stored map alone", NOT "clear it".
    //
    // `valueSources` is the one optional field on an otherwise full-replacement PUT, so
    // a client that never learned about it — a script, an older admin build mid-deploy,
    // a partial-update integration — used to erase every marker on the program by
    // saying nothing. That silently opened the activation gate: `toggle()` reads the
    // STORED map, found it empty, and let an unconfirmed number go live (FR-033). An
    // omitted field must never be the most destructive input a request can carry.
    //
    // When it IS sent it is pruned AFTER validation: deleting a table row that carried
    // a marker is a legal edit, and refusing it would trap the admin — the only escape
    // would be to un-mark a number they can no longer see.
    const persistedSources =
      dto.valueSources === undefined
        ? ((existing.valueSources ?? {}) as ValueSourceMap)
        : pruneValueSources(dto.valueSources, markerConfig);

    // FR-035 — introducing an estimate on a LIVE program switches it off, in the SAME
    // transaction as the save. Only NEWLY added markers count: re-saving a program
    // that already carried one must not keep re-deactivating it, or editing an
    // unrelated field on a known-unconfirmed program would fight the gate every time.
    const addedEstimates = newlyEstimatedPaths({
      before: existing.valueSources,
      after: persistedSources,
    });
    // FR-035's auto-deactivation is gone with the marker control. It took a LIVE program
    // off air the moment a save introduced a guessed number — correct while an operator
    // could mark and unmark one, and a program silently going dark for an invisible reason
    // now that they cannot.
    const deactivatedByEstimate = false;

    // FR-038 — every marker change is audited with the editor's identity. Computed
    // here so the event names exactly what moved rather than the whole map.
    const stillEstimated = new Set(estimatedPaths(persistedSources));
    const removedEstimates = estimatedPaths(existing.valueSources).filter(
      (path) => !stillEstimated.has(path),
    );

    // FR-019 — programCode immutable; ignore any submitted change.
    const before = existing;
    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await this.repo.updateWithVersion(
        existing.id,
        dto.version,
        {
          bankName: dto.bankName,
          ...((dto as { bankId?: string }).bankId !== undefined
            ? { bankId: (dto as { bankId?: string }).bankId ?? null }
            : {}),
          friendlyName: dto.friendlyName,
          friendlyNameAr: dto.friendlyNameAr ?? null,
          programNameKey: dto.programNameKey,
          programType: dto.programType,
          productCategory: dto.productCategory,
          isShariaCompliant: dto.isShariaCompliant ?? false,
          // `?? null`, never left undefined: this PUT is a full replacement, so an omitted
          // field means "this bank's own". Writing nothing would leave a program that once
          // took the product's plans unable to be given its own back.
          plansSource: dto.plansSource ?? null,
          dbrSource,
          carCondition: carConditionFor(dto.productCategory, dto.carCondition),
          // Full replacement, like the plans source: an absent list clears them.
          cases: casesFromWire(dto.cases) as unknown as JsonBlob | null,
          operatorNotes: dto.operatorNotes ?? null,
          operatorTips: dto.operatorTips ?? [],
          requiredDocuments: dto.requiredDocuments ?? [],
          // Full replacement like the required list: an absent list clears it.
          optionalDocuments: optionalDocumentsOf(dto),
          tenor: dto.tenor,
          loanLimits: dto.loanLimits,
          pricing: dto.pricing,
          eligibility: dto.eligibility,
          performanceCriteria: dto.performanceCriteria ?? null,
          incomeAssumption: persistedRule,
          fees: dto.fees,
          valueSources: persistedSources,
          // The forced deactivation rides on the SAME compare-and-swap write as the
          // save (FR-035). A second update would leave a window in which the program
          // is live with a number nobody has confirmed — which is the exact state the
          // gate exists to make impossible.
          ...(deactivatedByEstimate ? { active: false } : {}),
        },
        actor.id,
      );
      if (!next) {
        const fresh = await this.repo.findByProgramCode(programCode);
        throw new ConflictStaleDataException({
          submittedVersion: dto.version,
          currentVersion: fresh?.version ?? -1,
        });
      }

      const diff = computeStructuralDiff(before, next);
      await this.audit.create(
        {
          actorId: actor.id,
          targetId: null,
          bankProgramId: next.id,
          eventType: AuditEventType.BANK_PROGRAM_UPDATED,
          sourceIp: actor.sourceIp,

          payload: {
            programCode: next.programCode,
            diff,
          },
        },
        tx,
      );

      // FR-038 — one event per marker change, carrying the editor and the paths.
      // Append-only audit (Principle VI), not a feed for a screen: "who marked this,
      // and when" has to be answerable after the fact, and only an event answers it.
      if (addedEstimates.length > 0 || removedEstimates.length > 0) {
        await this.audit.create(
          {
            actorId: actor.id,
            targetId: null,
            bankProgramId: next.id,
            eventType: AuditEventType.BANK_PROGRAM_VALUE_SOURCE_CHANGED,
            sourceIp: actor.sourceIp,
            payload: {
              programCode: next.programCode,
              added: addedEstimates,
              removed: removedEstimates,
            },
          },
          tx,
        );
      }

      // FR-035 — recorded separately from an ordinary toggle so "why did this go
      // dark?" names the paths and the editor instead of reading as a flipped switch.
      if (deactivatedByEstimate) {
        await this.audit.create(
          {
            actorId: actor.id,
            targetId: null,
            bankProgramId: next.id,
            eventType: AuditEventType.BANK_PROGRAM_DEACTIVATED_BY_ESTIMATE,
            sourceIp: actor.sourceIp,
            payload: {
              programCode: next.programCode,
              paths: addedEstimates,
            },
          },
          tx,
        );
      }

      // Rate-update sister event (FR-031).
      const beforePricing = before.pricing as {
        baseRatePercent?: string;
        currentEffectiveRatePercent?: string;
        isVariableRate?: boolean;
      } | null;
      const afterPricing = next.pricing as {
        baseRatePercent?: string;
        currentEffectiveRatePercent?: string;
        isVariableRate?: boolean;
      };
      const beforeRate = beforePricing?.isVariableRate
        ? beforePricing?.currentEffectiveRatePercent
        : beforePricing?.baseRatePercent;
      const afterRate = afterPricing?.isVariableRate
        ? afterPricing?.currentEffectiveRatePercent
        : afterPricing?.baseRatePercent;
      if (beforeRate !== afterRate) {
        await this.audit.create(
          {
            actorId: actor.id,
            targetId: null,
            bankProgramId: next.id,
            eventType: AuditEventType.BANK_PROGRAM_RATE_UPDATED,
            sourceIp: actor.sourceIp,

            payload: {
              programCode: next.programCode,
              beforeEffectiveRate: beforeRate ?? null,
              afterEffectiveRate: afterRate ?? null,
              isVariableRate: afterPricing.isVariableRate ?? false,
            },
          },
          tx,
        );
      }

      return next;
    });

    const deprecatedKeys = await this.collectDeprecatedKeys(updated);
    return this.toResponse(updated, deprecatedKeys, { warnings, deactivatedByEstimate });
  }

  // --- CATALOG PROGRAM NAME: the ONE income proof --------------------------

  /** Read a catalog name's rule, and who is reading it. */
  async getProgramNameIncomeRule(
    programNameKey: string,
  ): Promise<ProgramNameIncomeRuleResponseDto> {
    const name = await this.enums.findProgramName(programNameKey);
    if (!name) {
      const active = await this.enums.getActiveMembers('program_name');
      throw new ProgramNameKeyUnknownException({
        programNameKey,
        activeKeys: active.map((m) => m.key),
      });
    }
    return this.toProgramNameIncomeRuleResponse(name);
  }

  /**
   * Set (or clear) what a catalog program name reads its income from, and the figures
   * every bank filed under it starts from.
   *
   * Three refusals, in this order, because they send the operator to different places:
   *
   *   1. the rule itself does not validate — the SAME `validateIncomeRule` the bank's
   *      own save runs, so a table the catalog accepts can never be one a program is
   *      then refused for
   *   2. the PROOF is changing while surrogate programs read the old one
   *      (`INCOME_PROOF_IN_USE`) — their tables are keyed by it, so letting this
   *      through would leave live programs quoting rows no applicant can match, with
   *      nothing on screen to say it happened
   *   3. the rule is being CLEARED while programs still take its figures — same
   *      refusal, because inheriting from nothing is how a configured program starts
   *      resolving `rule_unconfigured`
   *
   * Order 1 before 2 is deliberate: an operator fixing a typo in a table should get the
   * typo back, not a lecture about who else reads the proof.
   */
  async setProgramNameIncomeRule(
    programNameKey: string,
    dto: SetProgramNameIncomeRuleDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<ProgramNameIncomeRuleResponseDto> {
    const name = await this.enums.findProgramName(programNameKey);
    if (!name) {
      const active = await this.enums.getActiveMembers('program_name');
      throw new ProgramNameKeyUnknownException({
        programNameKey,
        activeKeys: active.map((m) => m.key),
      });
    }

    // A LINKED name's calculation is the product's. Refused before anything else, because
    // every later check would be asking questions about a rule this row is not allowed to
    // hold — and the natural failure downstream (`withStoredStructure` finds no stored
    // structure to overlay, so validation answers `no_steps`) names a missing step list
    // that was never missing.
    // Truthiness, not `!== null`: "linked" means a key is PRESENT. `undefined` reaches
    // here from any caller that builds the row without the column, and reading that as
    // linked would refuse a write on a name that is not.
    const linkedTo = name.surrogateProductKey;
    if (linkedTo) {
      throw new ProgramNameRuleLinkedException({ programNameKey, surrogateProductKey: linkedTo });
    }

    // `amounts` is dropped rather than rejected: it says whose figures a BANK PROGRAM
    // uses, and a name's figures are its own by definition. A client that sends it is
    // being redundant, not wrong.
    const incoming = dto.incomeRule as unknown as IncomeAssumptionConfig | null;
    let rule: IncomeAssumptionConfig | null = null;
    if (incoming !== null) {
      rule = normalizeIncomeAssumption(stripForeignMethodConfig(incoming));
      delete rule.amounts;
      // A cleared policy field arrives as `null` and must not reach the validator, which
      // reads it as an out-of-range percentage. After the carry, so an absent key still
      // means "keep what is stored".
      rule = dropClearedPolicy(withStoredStructure(rule, name.incomeRule));
    }

    if (rule !== null) {
      // A catalog name states the STRUCTURE and, at most, starting figures — the banks under
      // it fill their own in. Held to a bank's completeness standard, the compound frame
      // (four derivations, each one bank's) could never be saved at all.
      const violation = await validateIncomeRule(rule, this.incomeRuleContext(), {
        figuresRequired: false,
      });
      if (violation) throw incomeRuleException(violation);
    }

    const programs = await this.enums.programsUnderName(programNameKey);
    const proofChanged = (name.incomeRule?.strategy ?? null) !== (rule?.strategy ?? null);
    if (proofChanged) {
      // Every surrogate program under the name is affected, not only the ones that
      // typed their own table: a program on catalog amounts would silently start
      // reading a different fact, which is the same break one step further away.
      const blocked = programs.map((p) => p.programCode);
      if (blocked.length > 0) {
        throw new IncomeProofInUseException({ programNameKey, programCodes: blocked });
      }
    }

    // Markers are validated against the INCOMING rule and then pruned to it, exactly as
    // a program's are: the operator marks a figure in the same save that introduces it,
    // and a marker whose row this save deletes is stale rather than unknown.
    //
    // ABSENT is not the same as EMPTY, and conflating them deleted data. The catalog page
    // has no control that marks a figure, so it states nothing about markers — and a
    // wholesale replace against `{}` wiped every `team_estimated` marker on the name the
    // first time anyone saved a figure, with nothing on the screen able to restore them.
    // Absent now means "not touching markers": the stored set carries forward, pruned to
    // the paths this rule still has. An explicit map still replaces.
    const stating = dto.valueSources !== undefined;
    const submitted = dto.valueSources ?? name.valueSources ?? {};
    const allowed = catalogIncomeRulePaths(rule);
    const previously = catalogIncomeRulePaths(name.incomeRule);
    for (const [path, value] of Object.entries(submitted)) {
      if (value !== 'team_estimated') {
        // Only a SUBMITTED value can be refused. A stored marker carried forward is
        // already-written data; rejecting it would make the row unsavable by anyone.
        if (!stating) continue;
        throw new ValueSourceValueInvalidException({ path, value: String(value) });
      }
      if (stating && !allowed.has(path) && !previously.has(path)) {
        throw new ValueSourcePathUnknownException({ path });
      }
    }
    const valueSources: Record<string, 'team_estimated'> = {};
    for (const path of Object.keys(submitted)) {
      if (allowed.has(path)) valueSources[path] = 'team_estimated';
    }

    const saved = await this.enums.setProgramNameIncomeRule(
      programNameKey,
      rule,
      valueSources,
      actor.id,
    );
    await this.audit.create({
      // `targetId` is a FK to STAFF_ACCOUNT — it means "the staff member this event was
      // done to", not "the row this event was about". An enumeration id here is a FK
      // violation, which is how the whole save came back INTERNAL_ERROR after the rule
      // had already been written. The name's id travels in the payload, exactly as
      // every other `PLATFORM_ENUMERATION_UPDATED` writer sends it.
      actorId: actor.id,
      targetId: null,
      bankProgramId: null,
      eventType: AuditEventType.PLATFORM_ENUMERATION_UPDATED,
      sourceIp: actor.sourceIp,
      payload: {
        type: 'program_name',
        key: programNameKey,
        id: name.id,
        // Keyed `incomeRule` to match the column and the other assignment axes
        // (`questions.<category>`, `incomeBasis.<category>`). The STRATEGY is written
        // out separately because it is the part a reader of the log cares about — a
        // whole-blob diff buries "this name stopped reading academic rank".
        changes: {
          incomeRule: {
            before: name.incomeRule?.strategy ?? null,
            after: rule?.strategy ?? null,
            figuresChanged: stableJson(name.incomeRule ?? null) !== stableJson(rule ?? null),
          },
        },
      },
    });

    return this.toProgramNameIncomeRuleResponse(saved, programs);
  }

  // --- SURROGATE PRODUCTS ---------------------------------------------------

  /**
   * Every surrogate product, with the proof it reads and the names that sell it.
   *
   * INACTIVE ones included and flagged: an operator looking at the library needs to see
   * the retired ones to understand why a name still points at one, and the picker filters
   * them out at the point of CHOICE rather than here.
   */
  async listSurrogateProducts(): Promise<SurrogateProductSummaryDto[]> {
    // ONE repository call. It already carries the rule and the linked names, so there is
    // no per-row follow-up — this used to be 2N+1 round trips, serially.
    const products = await this.enums.listSurrogateProducts();
    const { capUsage, askCounts } = await this.productUsage();
    return products.map((p) => ({
      key: p.key,
      labelAr: p.labelAr,
      labelEn: p.labelEn,
      active: p.active,
      strategy: p.incomeRule?.strategy ?? null,
      outputKind: outputKindOf(p.incomeRule),
      // `waysOf` rather than a second count: one accessor decides what a way IS, so the list
      // and the form can never disagree about how many a product has.
      wayCount: wayCountOf(p.templateSpec),
      // What tells two one-way products of the same shape apart. Without it the board prints
      // the identical sentence on both and they read as one product entered twice.
      readsFactKeys: wayFactKeysOf(p.templateSpec),
      usedBy: p.usedBy,
      capPrograms: capUsage.get(p.key) ?? [],
      capOnly: isCapOnlyProduct(p),
      loanCategory: p.productLoanCategory,
      notReady: notReadyReasons(isCapOnlyProduct(p), p.incomeRule, askCounts.get(p.key) ?? 0),
      askCount: askCounts.get(p.key) ?? 0,
      ...(p.createdAt ? { createdAt: p.createdAt.toISOString() } : {}),
      ...(p.updatedAt ? { updatedAt: p.updatedAt.toISOString() } : {}),
    }));
  }

  /**
   * Product key → the programs capping their maximum by one of its answers, and how many
   * answers it reads.
   *
   * Two reads and an intersection in memory, rather than a query per product: the ask table
   * and the program table are each one scan, and the board asks this for every product at
   * once. A DERIVED join and not a stored column, for the reason the fact→list link is also
   * derived — the answer is already stated twice (in the product's asks and in the bank's cap
   * table) and a third statement is the one that goes stale.
   */
  private async productUsage(): Promise<{
    capUsage: Map<string, string[]>;
    askCounts: Map<string, number>;
  }> {
    const [asksByProduct, capFacts] = await Promise.all([
      this.productAsks.asksByProduct(),
      this.repo.capFactsByProgram(),
    ]);
    const capUsage = new Map<string, string[]>();
    const askCounts = new Map<string, number>();
    // How many products ask each question: a bank capping by a question another product also
    // asks is not held up by this one — deleting it leaves the question asked.
    const askers = new Map<string, number>();
    for (const asks of asksByProduct.values()) {
      for (const k of new Set(asks.map((ask) => ask.factKey))) askers.set(k, (askers.get(k) ?? 0) + 1);
    }
    for (const [productKey, asks] of asksByProduct) {
      askCounts.set(productKey, asks.length);
      const asked = new Set(asks.map((ask) => ask.factKey));
      const codes = capFacts
        .filter((program) =>
          program.factKeys.some((key) => asked.has(key) && (askers.get(key) ?? 0) <= 1),
        )
        .map((program) => program.programCode)
        .sort();
      if (codes.length > 0) capUsage.set(productKey, codes);
    }
    return { capUsage, askCounts };
  }

  /** What stops one product going live — the readiness `PUT …/active` enforces. */
  async surrogateProductNotReady(key: string): Promise<SurrogateProductNotReadyReason[]> {
    const [row, asks] = await Promise.all([
      this.enums.findSurrogateProduct(key),
      this.productAsks.asksFor(key),
    ]);
    if (!row) throw await this.surrogateProductNotFound(key);
    return notReadyReasons(isCapOnlyProduct(row), row.incomeRule, asks.length);
  }

  /**
   * One surrogate product: its calculation, and every bank program reachable through it.
   *
   * The reachability walk is the point of the page — "what breaks if I change this" has to
   * be answerable BEFORE the operator changes it, and the answer spans two hops (product →
   * names → programs) that no single existing read covers.
   */
  async getSurrogateProduct(key: string): Promise<SurrogateProductDetailDto> {
    // One list read serves BOTH the row and its `active` flag — the flag lives on the
    // registry value, not on the rule row. Previously this re-scanned the whole table for
    // that one boolean, after already having read the row.
    const all = await this.enums.listSurrogateProducts();
    const summary = all.find((p) => p.key === key);
    const row = await this.enums.findSurrogateProduct(key);
    if (!row || !summary) throw await this.surrogateProductNotFound(key);

    const nameKeys = summary.usedBy;
    // Concurrent, not serial: the names are independent and a product with several of them
    // paid for that latency on every page load. The labels ride alongside as ONE query for
    // the whole set rather than a second fan-out — the screen renders the name, and a slug
    // is not a name (the operator read the slug `doctors_in_practice` on a card labelled
    // "Doctors" and concluded the clinic-owner product had never been built).
    const [perName, labels, usage] = await Promise.all([
      Promise.all(nameKeys.map((n) => this.enums.programsUnderName(n))),
      this.enums.programNameLabels(nameKeys),
      this.productUsage(),
    ]);
    const names = nameKeys.map((nameKey, i) => ({
      key: nameKey,
      // A key the registry cannot resolve falls back to itself rather than to a blank: the
      // link is real, the row behind it is not, and the key is the only fact left to show.
      labelEn: labels.get(nameKey)?.labelEn ?? nameKey,
      labelAr: labels.get(nameKey)?.labelAr ?? nameKey,
      // Projected field by field rather than spread, so `strategy` — which the repository
      // carries for the save-path proof check and no screen renders — does not leak onto
      // the wire (A8).
      programs: (perName[i] ?? []).map((p) => ({
        programCode: p.programCode,
        friendlyName: p.friendlyName,
        friendlyNameAr: p.friendlyNameAr,
        bankNameEn: p.bankNameEn,
        bankNameAr: p.bankNameAr,
        ownAmounts: p.ownAmounts,
        ownTenor: p.ownTenor,
        ownIScoreTiers: p.ownIScoreTiers,
        ownLoanAmounts: p.ownLoanAmounts,
        ownRate: p.ownRate,
        followsPlans: p.followsPlans,
      })),
    }));

    return {
      key: row.key,
      labelAr: row.labelAr,
      labelEn: row.labelEn,
      active: summary.active,
      strategy: row.incomeRule?.strategy ?? null,
      outputKind: outputKindOf(row.incomeRule),
      wayCount: wayCountOf(row.templateSpec),
      readsFactKeys: wayFactKeysOf(row.templateSpec),
      usedBy: nameKeys,
      capPrograms: usage.capUsage.get(row.key) ?? [],
      capOnly: isCapOnlyProduct(row),
      loanCategory: row.productLoanCategory,
      notReady: notReadyReasons(
        isCapOnlyProduct(row),
        row.incomeRule,
        usage.askCounts.get(row.key) ?? 0,
      ),
      askCount: usage.askCounts.get(row.key) ?? 0,
      incomeRule: row.incomeRule === null ? null : normalizeIncomeAssumption(row.incomeRule),
      // The same two fields the catalog name's response carries, from the same resolver and
      // the same column — this is the screen that AUTHORS the amounts, so it has to be able
      // to render the grid they are filed under.
      cap: capShapeOf(row.key, row.templateSpec?.blueprintKey) ?? null,
      capDefaults: row.capDefaults,
      // The debt-burden caps a NEW program starts from — copied, like the amounts above.
      dbrDefaults: row.dbrDefaults,
      // The DURATION this product hands its programs. Beside `capDefaults` because the
      // screen renders the two on the same step, and deliberately NOT folded into it: one is
      // copied once at create and the other is read live, and a reader of this response has
      // to be able to tell which.
      tenorDefaults: row.tenorDefaults,
      // The SIZE it hands them, on the same terms as the duration above: read live, not
      // copied, and a reader has to be able to tell it from `capDefaults`.
      loanAmountDefaults: row.loanAmountDefaults,
      // The PRICE it hands them, on the same terms as the size above — and the only place
      // most programmes under it are priced from, since the wizard stopped asking.
      rateDefaults: row.rateDefaults,
      planDefaults: row.planDefaults,
      // The TIERS it hands them, beside the duration and on the same terms: read live, so a
      // change here moves every program that states none of its own. This is the screen that
      // states them, so it renders what it is handing out.
      iScoreDefaults: row.iScoreDefaults,
      template: row.templateSpec,
      valueSources: row.valueSources,
      names,
    };
  }

  /**
   * Set a surrogate product's calculation — the archetype every linked name quotes off.
   *
   * The same validated write the catalog name's rule goes through, with one difference
   * that matters and one that does not:
   *
   *   · `figuresRequired: false`, same as a catalog write. A product's figures are its
   *     BANKS' to fill; held to a bank's completeness the compound frame — four
   *     derivations, each one bank's — could never be saved at all.
   *   · the PROOF-CHANGE refusal reaches FURTHER than a catalog name's. `INCOME_PROOF_IN_USE`
   *     exists because a bank's stored table is keyed by the proof it was written against,
   *     and moving that out from under it leaves live programs quoting rows no applicant can
   *     match. A product is read by every name linked to it, so the blocked set is the union
   *     of the programs under all of them — two hops, not one.
   *
   *     An earlier version of this comment claimed the check was "enforced one level down by
   *     `assertIncomeProofMatchesName`". That was wrong: that function runs only when a BANK
   *     PROGRAM is saved, so nothing ran as a consequence of THIS write and an operator could
   *     repoint five live programs with a 200 and no warning.
   */
  async setSurrogateProductIncomeRule(
    key: string,
    dto: SetProgramNameIncomeRuleDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<SurrogateProductDetailDto> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);

    const incoming = dto.incomeRule as unknown as IncomeAssumptionConfig | null;
    let rule: IncomeAssumptionConfig | null = null;
    if (incoming !== null) {
      rule = normalizeIncomeAssumption(stripForeignMethodConfig(incoming));
      // `amounts` says whose figures a BANK PROGRAM uses. A product's figures are its own
      // by definition, so the field is dropped rather than refused — same as a catalog name.
      delete rule.amounts;
      // A figures-only write keeps the structure already stored. This is what lets the
      // product screen save an edited table without re-posting a step list it merely
      // rendered — re-posting would let a stale screen replace the product itself.
      rule = dropClearedPolicy(withStoredStructure(rule, row.incomeRule));
    }

    if (rule !== null) {
      const violation = await validateIncomeRule(rule, this.incomeRuleContext(), {
        figuresRequired: false,
      });
      if (violation) throw incomeRuleException(violation);
    }

    // The proof-change refusal, reaching through every name linked to this product.
    //
    // A bank's stored table is keyed by the proof it was written against, so changing or
    // clearing the product's strategy while programs read it leaves them quoting rows no
    // applicant can match — or resolving `rule_unconfigured` — with nothing on screen
    // saying so. Two hops, because a product is read by names and names are read by
    // programs: the blocked set is the union.
    //
    // Every program under a linked name counts, not only the ones on their own amounts:
    // a program on `amounts: 'catalog'` would silently start reading a different fact,
    // which is the same break one step further away.
    const affected = await this.programsReadingProduct(key);
    const proofChanged = (row.incomeRule?.strategy ?? null) !== (rule?.strategy ?? null);
    if (proofChanged && affected.length > 0) {
      throw new IncomeProofInUseException({ programNameKey: key, programCodes: affected });
    }

    const valueSources = this.resolveRuleValueSources(
      dto.valueSources,
      row.valueSources,
      rule,
      row.incomeRule,
      row.planDefaults,
      row.iScoreDefaults,
    );

    // ADVANCED IS ONE-WAY, and this is where it happens.
    //
    // A write that states `steps`/`gates`/`output` is an edit of the raw step list — the
    // form did not produce it and cannot describe it. Keeping the stored form would leave
    // the screen offering to edit a calculation that is no longer the one running, and the
    // next save from that form would silently discard the hand edit.
    //
    // A FIGURES-ONLY write states none of the three (`withStoredStructure` overlays the
    // stored ones), so editing a table on a form-authored product leaves its form intact.
    const authoredByHand =
      incoming !== null &&
      (incoming.steps !== undefined ||
        incoming.gates !== undefined ||
        incoming.output !== undefined);

    await this.enums.setSurrogateProductIncomeRule(
      key,
      rule,
      valueSources,
      actor.id,
      authoredByHand ? null : undefined,
    );
    await this.audit.create({
      actorId: actor.id,
      // A FK to STAFF_ACCOUNT — "the staff member this was done to", never the row it was
      // about. The product's id travels in the payload, as every other
      // PLATFORM_ENUMERATION_UPDATED writer sends it.
      targetId: null,
      bankProgramId: null,
      eventType: AuditEventType.PLATFORM_ENUMERATION_UPDATED,
      sourceIp: actor.sourceIp,
      payload: {
        type: 'surrogate_product',
        key,
        id: row.id,
        changes: {
          incomeRule: {
            before: row.incomeRule?.strategy ?? null,
            after: rule?.strategy ?? null,
            figuresChanged: stableJson(row.incomeRule ?? null) !== stableJson(rule ?? null),
            // Called out beside the figures rather than folded into them: this one cap is
            // read by every bank program under the product that states none of its own
            // (`withInheritedDbrCap`), so a change here moves live quotes and the log has
            // to say what it was.
            dbrCapPercentOverride: {
              before: row.incomeRule?.dbrCapPercentOverride ?? null,
              after: rule?.dbrCapPercentOverride ?? null,
            },
          },
        },
      },
    });

    return this.getSurrogateProduct(key);
  }

  /**
   * Set (or clear) the default maximum-loan AMOUNTS every new bank program under this
   * product starts its grid from.
   *
   * Mirrors `setSurrogateProductIncomeRule` step for step — the same 404, the same actor,
   * the same `PLATFORM_ENUMERATION_UPDATED` audit event keyed by the column it wrote, the
   * same "read the product back" return — with two differences, both of which follow from
   * these being FIGURES and not a calculation:
   *
   *   · there is no proof-change refusal to make. `INCOME_PROOF_IN_USE` exists because a
   *     bank's stored table is keyed by the proof it was written against; a default amount
   *     is copied into a program at creation and read by nothing afterwards, so changing it
   *     cannot move a figure any live program quotes;
   *   · the AXES are not writable at all. They come from the blueprint (`capShapeOf`), so
   *     the body carries rows and nothing else, and a product with no declared grid is
   *     refused rather than handed a set of figures nothing can file.
   *
   * An EMPTY `rows` clears them, stored as SQL NULL — one spelling per state.
   */
  async setSurrogateProductCapDefaults(
    key: string,
    dto: SetSurrogateProductCapDefaultsDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<SurrogateProductDetailDto> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);

    const blueprintKey = row.templateSpec?.blueprintKey ?? null;
    const shape = capShapeOf(row.key, blueprintKey);
    if (shape === undefined) {
      throw new SurrogateProductNoCapException({ productKey: row.key, blueprintKey });
    }

    const rows = dto.rows as unknown as MaxLoanByFactRow[];
    if (rows.length > 0) {
      // Validated as the ENGINE will read it: the product's axes plus the operator's rows,
      // which is exactly the object a program under this product ends up storing. Anything
      // less would let the product hand out figures its own programs are refused for.
      const config: MaxLoanByFactConfig = {
        factKey: shape.factKey,
        ...(shape.columnFactKey !== undefined ? { columnFactKey: shape.columnFactKey } : {}),
        ...(shape.rowVia !== undefined ? { rowVia: shape.rowVia } : {}),
        ...(shape.columnVia !== undefined ? { columnVia: shape.columnVia } : {}),
        onNoMatch: shape.onNoMatch,
        rows,
      };
      // The GRID check first, deliberately. Both checks catch a mistyped key, but this one
      // answers with the keys that are on the operator's screen at that moment, where
      // `unknown_row_key` answers with every option the question offers — a longer list, and
      // one that includes answers this product's grid does not price.
      const outsideShape = validateCapRowsAgainstProduct(config, shape);
      const violation =
        outsideShape ?? (await validateMaxLoanByFact(config, this.incomeRuleContext()));
      if (violation) throw this.maxLoanByFactException(violation);
    }

    const stored = rows.length === 0 ? null : rows;
    const saved = await this.enums.setSurrogateProductCapDefaults(key, stored, actor.id);
    await this.audit.create({
      actorId: actor.id,
      // A FK to STAFF_ACCOUNT — "the staff member this was done to", never the row it was
      // about. The product's id travels in the payload, as every other
      // PLATFORM_ENUMERATION_UPDATED writer sends it.
      targetId: null,
      bankProgramId: null,
      eventType: AuditEventType.PLATFORM_ENUMERATION_UPDATED,
      sourceIp: actor.sourceIp,
      payload: {
        type: 'surrogate_product',
        key,
        id: row.id,
        // Keyed `capDefaults` to match the column, exactly as the rule write keys
        // `incomeRule`. The COUNT is written out separately because it is the part a reader
        // of the log cares about — "this product stopped stating any starting amounts" is
        // buried in a whole-blob diff.
        changes: {
          capDefaults: {
            before: row.capDefaults?.length ?? null,
            after: stored?.length ?? null,
            figuresChanged: stableJson(row.capDefaults ?? null) !== stableJson(stored ?? null),
          },
        },
      },
    });

    return this.getSurrogateProduct(saved.key);
  }

  /**
   * Set a surrogate product's debt-burden caps: the flat cap (required) and one per kind of
   * applicant (optional). Blank per-applicant entries are dropped, so "no cap of its own" has
   * one spelling.
   *
   * MIRRORED (v37.7.0): every bank program under a name selling this product that follows the
   * catalog (`dbrSource = 'catalog'`) is rewritten to these figures, so a change here moves
   * their live quotes. A program on its own figures is never written.
   */
  async setSurrogateProductDbrDefaults(
    key: string,
    dto: SetSurrogateProductDbrDefaultsDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<SurrogateProductDetailDto> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);

    const stored = dbrDefaultsFromDto(dto);

    const saved = await this.enums.setSurrogateProductDbrDefaults(key, stored, actor.id);
    await this.mirrorDbrToFollowers(await this.enums.programNamesLinkedTo(key), stored, actor, {
      type: 'surrogate_product',
      key,
    });
    await this.audit.create({
      actorId: actor.id,
      // A FK to STAFF_ACCOUNT — "the staff member this was done to", never the row it was
      // about. The product's id travels in the payload, as every other
      // PLATFORM_ENUMERATION_UPDATED writer sends it.
      targetId: null,
      bankProgramId: null,
      eventType: AuditEventType.PLATFORM_ENUMERATION_UPDATED,
      sourceIp: actor.sourceIp,
      payload: {
        type: 'surrogate_product',
        key,
        id: row.id,
        // Before and after in full: a handful of percentages, and the whole decision.
        changes: { dbrDefaults: { before: row.dbrDefaults, after: stored } },
      },
    });

    return this.getSurrogateProduct(saved.key);
  }

  /**
   * Set a catalog PROGRAM NAME's own debt-burden caps (v37.7.0) — the program catalog's figure
   * for a name that sells no surrogate product. Same body and bounds as the product's.
   *
   * REFUSED on a name that sells a product (`PROGRAM_NAME_RULE_LINKED`): there the product's
   * caps are the catalog's, and a second figure on the name would be one nobody reads.
   *
   * MIRRORED into every bank program under the name that follows the catalog, as the product's
   * are; a program on its own figures is never written.
   */
  async setProgramNameDbrDefaults(
    programNameKey: string,
    dto: SetSurrogateProductDbrDefaultsDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<ProgramNameIncomeRuleResponseDto> {
    const name = await this.enums.findProgramName(programNameKey);
    if (!name) {
      const active = await this.enums.getActiveMembers('program_name');
      throw new ProgramNameKeyUnknownException({
        programNameKey,
        activeKeys: active.map((m) => m.key),
      });
    }
    if (name.surrogateProductKey) {
      throw new ProgramNameRuleLinkedException({
        programNameKey,
        surrogateProductKey: name.surrogateProductKey,
      });
    }
    const stored = dbrDefaultsFromDto(dto);
    const saved = await this.enums.setProgramNameDbrDefaults(programNameKey, stored, actor.id);
    await this.mirrorDbrToFollowers([programNameKey], stored, actor, {
      type: 'program_name',
      key: programNameKey,
    });
    await this.audit.create({
      actorId: actor.id,
      targetId: null,
      bankProgramId: null,
      eventType: AuditEventType.PLATFORM_ENUMERATION_UPDATED,
      sourceIp: actor.sourceIp,
      payload: {
        type: 'program_name',
        key: programNameKey,
        id: name.id,
        changes: { dbrDefaults: { before: name.dbrDefaults, after: stored } },
      },
    });
    return this.toProgramNameIncomeRuleResponse(saved);
  }

  /**
   * Rewrite every follower's caps under these names to the catalog's (v37.7.0), one audit
   * event each, in ONE transaction — a catalog save never leaves half its followers on the
   * old figures. A follower already holding them is not written (no version bump for nothing).
   */
  private async mirrorDbrToFollowers(
    programNameKeys: readonly string[],
    dbr: DbrDefaults,
    actor: { id: string; sourceIp: string | null },
    from: { type: 'surrogate_product' | 'program_name'; key: string },
  ): Promise<void> {
    if (!statesCatalogDbr(dbr) || programNameKeys.length === 0) return;
    await this.prisma.$transaction(async (tx) => {
      const followers = await this.repo.findDbrFollowers(programNameKeys, tx);
      for (const follower of followers) {
        if (mirrorsCatalogDbr(follower.eligibility, dbr)) continue;
        const next = withCatalogDbr((follower.eligibility ?? {}) as object, dbr);
        await this.repo.writeMirroredEligibility(follower.id, next as JsonBlob, actor.id, tx);
        await this.audit.create(
          {
            actorId: actor.id,
            targetId: null,
            bankProgramId: follower.id,
            eventType: AuditEventType.BANK_PROGRAM_UPDATED,
            sourceIp: actor.sourceIp,
            payload: {
              programCode: follower.programCode,
              dbrMirroredFrom: from,
              changes: {
                eligibility: {
                  before: dbrPartOf(follower.eligibility),
                  after: dbrPartOf(next),
                },
              },
            },
          },
          tx,
        );
      }
    });
  }

  /**
   * The program catalog's debt-burden caps for one name (v37.7.0): the surrogate product's
   * when the name sells one, the name's own otherwise. `null` when that states no flat cap.
   */
  private async catalogDbrFor(programNameKey: string | null | undefined): Promise<CatalogDbr | null> {
    if (!programNameKey) return null;
    const name = await this.enums.findProgramName(programNameKey);
    if (!name) return null;
    const linked = name.surrogateProductKey || null;
    const dbr =
      linked === null
        ? name.dbrDefaults
        : ((await this.enums.findSurrogateProduct(linked))?.dbrDefaults ?? null);
    return statesCatalogDbr(dbr) ? dbr : null;
  }

  /**
   * The `dbrSource` a program save stores, with the request's eligibility made to match
   * (v37.7.0). `'catalog'` writes the catalog's caps over whatever the request carried — the
   * server, not the form, decides what a follower holds — and falls back to own under a name
   * whose catalog states none. Absent stays NULL (= own), so a client that never heard of the
   * field changes nothing.
   *
   * MUTATES `dto.eligibility`, deliberately and before any check, so every validation below
   * sees exactly the blob that is stored.
   */
  private async applyDbrSource(dto: CreateBankProgramDto): Promise<DbrSource | null> {
    if (dto.dbrSource === undefined) return null;
    if (dto.dbrSource === 'own') return 'own';
    const dbr = await this.catalogDbrFor(dto.programNameKey);
    if (dbr === null) return 'own';
    dto.eligibility = withCatalogDbr(dto.eligibility, dbr);
    return 'catalog';
  }

  /**
   * Set (or clear, with `null`) a surrogate product's default loan duration.
   *
   * INHERITED, not copied, which is the whole difference from the cap defaults above. A
   * program that states no months of its own reads these at quote time (`effectiveTenor`,
   * merged in `toBankProgramSnapshot`), so changing them moves every one of them — the same
   * live posture the debt-burden cap and the I-Score tiers already have, and the operator's
   * explicit decision.
   *
   * THE CLEAR IS THE ONE REFUSAL, and it is not caution about live figures — a change moves
   * live quotes here and is allowed. It is about what the two do to a program that states
   * nothing: a change gives it different months, a clear gives it NONE, and a loan with no
   * term cannot be priced at all. Every inheriting program would stop quoting, reported to a
   * customer as `tenor.maxMonths`. So the clear is refused and the programs are NAMED, which
   * is what makes "give each of them its own duration first" something an operator can act
   * on.
   *
   * Counted across every program under this product's names, not only the surrogate ones: a
   * catalog name can carry both kinds, and each stores a `tenor`.
   */
  async setSurrogateProductTenorDefaults(
    key: string,
    dto: SetSurrogateProductTenorDefaultsDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<SurrogateProductDetailDto> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);

    const stored: TenorDefaults | null =
      dto.tenor === null
        ? null
        : { minMonths: dto.tenor.minMonths, maxMonths: dto.tenor.maxMonths };

    // Inverted is refused here as well as on a bank program's own save: both months are in
    // range individually and the DTO cannot compare them, and a product stating 84–6 would
    // hand every program under it a range that can never lend.
    if (stored !== null && stored.minMonths > stored.maxMonths) {
      throw new ProgramRangeInvalidException({
        field: 'tenorDefaults',
        min: stored.minMonths,
        max: stored.maxMonths,
      });
    }

    if (stored === null && row.tenorDefaults !== null) {
      const inheriting = await this.enums.programsInheritingTenor(key);
      if (inheriting.length > 0) {
        throw new SurrogateProductTenorInUseException({
          count: inheriting.length,
          // Capped for a person to read. The count is the honest total either way, and a
          // dialog printing forty codes has stopped being a list and become a wall.
          programCodes: inheriting.slice(0, 20),
        });
      }
    }

    const saved = await this.enums.setSurrogateProductTenorDefaults(key, stored, actor.id);
    await this.audit.create({
      actorId: actor.id,
      // A FK to STAFF_ACCOUNT — "the staff member this was done to", never the row it was
      // about. The product's id travels in the payload, as every other
      // PLATFORM_ENUMERATION_UPDATED writer sends it.
      targetId: null,
      bankProgramId: null,
      eventType: AuditEventType.PLATFORM_ENUMERATION_UPDATED,
      sourceIp: actor.sourceIp,
      payload: {
        type: 'surrogate_product',
        key,
        id: row.id,
        // BEFORE and AFTER in full, not a count. There are two numbers, they are the whole
        // decision, and they move live quotes — so the log has to be able to answer "what
        // were the months yesterday" without a second lookup.
        changes: {
          tenorDefaults: {
            before: row.tenorDefaults,
            after: stored,
          },
        },
      },
    });

    return this.getSurrogateProduct(saved.key);
  }

  /**
   * Is every applicant this program quotes priced by a rate TABLE rather than by the flat
   * base rate?
   *
   * What this exists to stop: a flat rate that can never price anything being demanded
   * anyway. `auto_down_payment_income` prices from `rateByFact` — 10/9/8/7/6 by the deposit,
   * and `onNoMatch: 'reject'` — so the cascade reaches `baseRatePercent` for nobody, and the
   * old unconditional check forced the operator to type a figure with no effect on any
   * quote. A number an operator curates and that moves nothing is the defect this codebase
   * deletes on sight; requiring one is the same defect with a 422 in front of it.
   *
   * BOTH HALVES ARE LOAD-BEARING, and neither is enough alone:
   *
   *  - A grid must APPLY. Its own (`pricing.rateByFact`), or the product's when this program
   *    reads the product's plans — which is exactly what `effectivePlanPricing` merges, read
   *    here off the same resolution the duration and the size are checked against, so the
   *    save path and the engine cannot disagree about which table prices this program.
   *
   *  - That grid must REFUSE on no-match. `useFallback` hands an unmatched applicant back to
   *    the rest of the pricing cascade, which ends at `baseRatePercent` — so a blank one
   *    there is not "priced by the table", it is a quote that reaches `PROGRAM_MISCONFIGURED`
   *    for whoever the table does not cover. Only `reject` guarantees the flat rate is
   *    unreachable, and it is a STATED refusal (`NO_RATE_FOR_ANSWER`) rather than a silence.
   */
  private aRateGridPrices(
    dto: CreateBankProgramDto | UpdateBankProgramDto,
    catalogResolution: CatalogRuleResolution | undefined,
  ): boolean {
    const own = dto.pricing.rateByFact;
    const grid =
      own ??
      (inheritsProductPlans(dto.plansSource)
        ? catalogPlansOf(catalogResolution)?.rateByFact
        : undefined);
    return grid?.onNoMatch === 'reject';
  }

  /**
   * Set (or clear, with `null`) a surrogate product's default loan size.
   *
   * The sibling of `setSurrogateProductTenorDefaults` above, on the same terms and with the
   * same one refusal: a CHANGE is free and moves every inheriting program, a CLEAR would
   * leave them with no size at all, which cannot be quoted — so it is refused and the
   * programs are NAMED, which is what makes "give each of them its own amounts first"
   * something an operator can act on.
   *
   * Counted across every program under this product's names, not only the surrogate ones:
   * a catalog name can carry both kinds, and each stores a `loanLimits`.
   */
  async setSurrogateProductLoanAmountDefaults(
    key: string,
    dto: SetSurrogateProductLoanAmountDefaultsDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<SurrogateProductDetailDto> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);

    const stored: LoanAmountDefaults | null =
      dto.loanAmounts === null
        ? null
        : {
            minAmountEGP: dto.loanAmounts.minAmountEGP,
            maxAmountEGP: dto.loanAmounts.maxAmountEGP,
          };

    // Inverted is refused here as well as on a bank program's own save: both amounts are in
    // range individually and the DTO cannot compare them, and a product stating 3,000,000 to
    // 1,000,000 would hand every program under it a range that can never lend. Compared as
    // Decimals, never as numbers or strings — '900000' > '1000000' is TRUE lexically.
    if (stored !== null) {
      const min = new Decimal(stored.minAmountEGP);
      const max = new Decimal(stored.maxAmountEGP);
      if (max.lessThanOrEqualTo(0) || min.greaterThan(max)) {
        throw new ProgramRangeInvalidException({
          field: 'loanAmountDefaults',
          min: stored.minAmountEGP,
          max: stored.maxAmountEGP,
        });
      }
    }

    if (stored === null && row.loanAmountDefaults !== null) {
      const inheriting = await this.enums.programsInheritingLoanAmounts(key);
      if (inheriting.length > 0) {
        throw new SurrogateProductLoanAmountsInUseException({
          count: inheriting.length,
          // Capped for a person to read, exactly as the duration's refusal caps it.
          programCodes: inheriting.slice(0, 20),
        });
      }
    }

    const saved = await this.enums.setSurrogateProductLoanAmountDefaults(key, stored, actor.id);
    await this.audit.create({
      actorId: actor.id,
      targetId: null,
      bankProgramId: null,
      eventType: AuditEventType.PLATFORM_ENUMERATION_UPDATED,
      sourceIp: actor.sourceIp,
      payload: {
        type: 'surrogate_product',
        key,
        id: row.id,
        // BEFORE and AFTER in full, for the reason the duration logs both: two figures that
        // move live quotes, and the log must answer "what were they yesterday" on its own.
        changes: {
          loanAmountDefaults: {
            before: row.loanAmountDefaults,
            after: stored,
          },
        },
      },
    });

    return this.getSurrogateProduct(saved.key);
  }

  /**
   * Set (or clear, with `null`) a surrogate product's default INTEREST RATE.
   *
   * The third sibling of the two above, on the same terms and with the same one refusal: a
   * CHANGE is free and re-prices every program that states none, a CLEAR would leave them
   * with no price at all, which cannot be quoted — so it is refused and the programs are
   * NAMED.
   *
   * It is also the SCREEN a price is typed on now. The bank-program wizard's rate card was
   * deleted, so for every programme under this product that states nothing, this is the one
   * place the figure exists.
   *
   * THE CROSS-FIELD RULE IS THE PROGRAM'S OWN, deliberately reusing
   * `InvalidVariableRateConfigurationException`: a product that states a variable rate with
   * no effective figure, or a fixed one with both boxes filled, would hand every program
   * under it a price the cascade cannot read. One rule, one exception, both sides.
   *
   * Counted across every program under this product's names, not only the surrogate ones: a
   * catalog name can carry both kinds, and each stores a `pricing`.
   */
  async setSurrogateProductRateDefaults(
    key: string,
    dto: SetSurrogateProductRateDefaultsDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<SurrogateProductDetailDto> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);

    const stored: RateDefaults | null =
      dto.rate === null
        ? null
        : {
            isVariableRate: dto.rate.isVariableRate,
            ...(dto.rate.baseRatePercent === undefined
              ? {}
              : { baseRatePercent: dto.rate.baseRatePercent }),
            ...(dto.rate.currentEffectiveRatePercent === undefined
              ? {}
              : { currentEffectiveRatePercent: dto.rate.currentEffectiveRatePercent }),
            ...(dto.rate.variableRateNote === undefined
              ? {}
              : { variableRateNote: dto.rate.variableRateNote }),
            ...(dto.rate.rateBasis === undefined ? {} : { rateBasis: dto.rate.rateBasis }),
          };

    if (stored !== null) {
      const filled = (value: string | undefined): boolean => value !== undefined && value !== '';
      if (stored.isVariableRate) {
        if (!filled(stored.currentEffectiveRatePercent)) {
          throw new InvalidVariableRateConfigurationException(
            'currentEffectiveRate',
            'currentEffectiveRate is REQUIRED when isVariableRate=true',
          );
        }
        if (filled(stored.baseRatePercent)) {
          throw new InvalidVariableRateConfigurationException(
            'baseRate',
            'baseRate MUST be empty when isVariableRate=true',
          );
        }
      } else {
        if (!filled(stored.baseRatePercent)) {
          throw new InvalidVariableRateConfigurationException(
            'baseRate',
            'baseRate is REQUIRED when isVariableRate=false',
          );
        }
        if (filled(stored.currentEffectiveRatePercent)) {
          throw new InvalidVariableRateConfigurationException(
            'currentEffectiveRate',
            'currentEffectiveRate MUST be empty when isVariableRate=false',
          );
        }
      }
    }

    if (stored === null && row.rateDefaults !== null) {
      const inheriting = await this.enums.programsInheritingRate(key);
      if (inheriting.length > 0) {
        throw new SurrogateProductRateInUseException({
          count: inheriting.length,
          // Capped for a person to read, exactly as the duration's refusal caps it.
          programCodes: inheriting.slice(0, 20),
        });
      }
    }

    const saved = await this.enums.setSurrogateProductRateDefaults(key, stored, actor.id);
    await this.audit.create({
      actorId: actor.id,
      targetId: null,
      bankProgramId: null,
      eventType: AuditEventType.PLATFORM_ENUMERATION_UPDATED,
      sourceIp: actor.sourceIp,
      payload: {
        type: 'surrogate_product',
        key,
        id: row.id,
        // BEFORE and AFTER in full, for the reason the duration logs both — and with one more
        // behind it: this is a PRICE, and the log has to answer "what were we quoting
        // yesterday" without a second lookup.
        changes: {
          rateDefaults: {
            before: row.rateDefaults,
            after: stored,
          },
        },
      },
    });

    return this.getSurrogateProduct(saved.key);
  }

  /**
   * Set (or clear, with `null`) a surrogate product's default I-SCORE TIER TABLE.
   *
   * NO CLEAR REFUSAL, on exactly the reasoning `setSurrogateProductPlanDefaults` below
   * states: a cleared duration leaves an inheriting program with NO term and it cannot be
   * priced at all, where cleared tiers leave it multiplying by 100% — which is a priceable
   * quote and was the answer for every program on this platform before v26.2.0. Nothing
   * stops quoting, so refusing would be a gate over a state that is merely a change.
   *
   * It IS a change that moves live figures, though, for every program under this product
   * that states no tiers of its own — up to −20% at a score under 550 and +10% over 700 on
   * the seeded illustration. That is the operator's explicit live-inheritance decision, and
   * what this method owes it is the audit record below (before AND after, in full) and the
   * reach count the screen shows before the save.
   *
   * Validated through `validateIScoreTiers`, the SAME authority a bank program's own table
   * runs through, so a table cannot be accepted by one door and refused by the other. That
   * is where `coverAll` lives: a tier table must start at 0 and leave its top open, because
   * a score it misses would multiply by a figure the operator never typed.
   */
  async setSurrogateProductIScoreDefaults(
    key: string,
    dto: SetSurrogateProductIScoreDefaultsDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<SurrogateProductDetailDto> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);

    const stored: IScoreTiers | null =
      dto.tiers === null ? null : { bands: dto.tiers.bands.map((b) => ({ ...b })) };

    const violation = validateIScoreTiers(stored);
    if (violation) throw incomeRuleException(violation);

    const saved = await this.enums.setSurrogateProductIScoreDefaults(key, stored, actor.id);
    await this.audit.create({
      actorId: actor.id,
      targetId: null,
      bankProgramId: null,
      eventType: AuditEventType.PLATFORM_ENUMERATION_UPDATED,
      sourceIp: actor.sourceIp,
      payload: {
        type: 'surrogate_product',
        key,
        id: row.id,
        // BEFORE and AFTER in full, for the reason the duration and the loan size log both:
        // these figures move live quotes with no refusal in front of them, so the log has to
        // answer "what were they yesterday" on its own.
        changes: {
          iScoreDefaults: {
            before: row.iScoreDefaults,
            after: stored,
          },
        },
      },
    });

    return this.getSurrogateProduct(saved.key);
  }

  /**
   * The product's default PLAN tables — the rate, the term ceiling, the financed share and
   * the floor every program that opted in reads.
   *
   * NO CLEAR REFUSAL, unlike the duration above, and the asymmetry is the point. A cleared
   * duration leaves an inheriting program with NO term and it cannot be priced at all; a
   * cleared plan table leaves it on its own `baseRatePercent`, `minAmountEGP` and
   * `ltvCeilingPercent`, every one of which still exists. Nothing stops quoting, so refusing
   * would be a gate over a state that is merely a change.
   *
   * Each grid is validated against the same fact registry a bank program's own is held to,
   * and with the same value kinds — a share is `sharePercent` and not `ratePercent`, because
   * the latter allows 999.9999 and a share above 100 caps nothing.
   */
  async setSurrogateProductPlanDefaults(
    key: string,
    dto: SetSurrogateProductPlanDefaultsDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<SurrogateProductDetailDto> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);

    const stored = dto.plans === null ? null : ({ ...dto.plans } as Record<string, unknown>);

    if (stored !== null) {
      const gridRegistry = await this.enums.surrogateFactRegistry();
      const slots = [
        ['rateByFact', 'ratePercent'],
        ['maxMonthsByFact', 'months'],
        ['minMonthsByFact', 'months'],
        ['ltvCeilingByFact', 'sharePercent'],
        ['minAmountByFact', 'amountEGP'],
        ['carInsuranceRateByFact', 'sharePercent'],
        ['maxCarAgeAtEndYearsByFact', 'years'],
        ['interestFreeYearsByFact', 'years'],
        ['maxVehicleAgeYearsByFact', 'years'],
      ] as const;
      const optionCodes: Record<string, readonly string[]> = {};
      for (const [slot] of slots) {
        const config = stored[slot] as FactGridConfig | undefined;
        for (const axis of config?.axes ?? []) {
          const factKey = axis?.factKey;
          if (typeof factKey !== 'string' || factKey in optionCodes) continue;
          const questionCode = gridRegistry.find((f) => f.key === factKey)?.questionCode;
          if (questionCode === undefined) continue;
          optionCodes[factKey] = await this.enums.questionOptionCodes(questionCode);
        }
      }
      for (const [slot, valueKind] of slots) {
        const config = stored[slot] as FactGridConfig | undefined;
        if (config === undefined) continue;
        const violation = validateFactGrid({
          config,
          fieldPath: `planDefaults.${slot}`,
          valueKind,
          registry: gridRegistry,
          optionCodesByFact: optionCodes,
        });
        if (violation) throw new FactGridInvalidException(violation);
      }
    }

    const saved = await this.enums.setSurrogateProductPlanDefaults(key, stored, actor.id);
    await this.audit.create({
      actorId: actor.id,
      targetId: null,
      bankProgramId: null,
      eventType: AuditEventType.PLATFORM_ENUMERATION_UPDATED,
      sourceIp: actor.sourceIp,
      payload: {
        type: 'surrogate_product',
        key,
        id: row.id,
        // BEFORE and AFTER in full. These tables move live quotes for every program that
        // opted in, so the log has to answer "what did this price yesterday" on its own.
        changes: {
          planDefaults: {
            before: row.planDefaults ?? null,
            after: stored,
          },
        },
      },
    });

    return this.getSurrogateProduct(saved.key);
  }

  // --- the friendly form ------------------------------------------------------

  /** The starter shapes. Structure only — the admin supplies the words, in both locales. */
  surrogateProductTemplateStarters(): readonly TemplateStarter[] {
    return templateStarters();
  }

  /**
   * The form behind a product, and what it currently compiles to.
   *
   * `advanced` rather than an error when there is no form: the screen needs to SAY that the
   * calculation was authored by hand, and a 409 on a read would leave it with nothing to
   * say it about. The refusal belongs on the write.
   */
  async getSurrogateProductTemplate(key: string): Promise<SurrogateProductTemplateResponseDto> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);

    const template = row.templateSpec;
    return {
      key: row.key,
      labelAr: row.labelAr,
      labelEn: row.labelEn,
      template,
      // The SHAPE is recompiled rather than echoed: if the stored rule and the stored form
      // ever disagreed, the form is what the operator is about to edit and the compile is
      // what a save would produce. Showing the stored steps would hide exactly that.
      //
      // The FIGURES are the stored ones, and they have to be, because `compileTemplate`
      // emits a shape and no `stepParams` at all. Without them this screen opened every
      // catalog default as an empty box reading "No default set" over a product that states
      // one — and then, on the next Save, POSTED that emptiness: the page always sends
      // `stepParams`, `{}` is not nullish, so the fallback to the stored figures in
      // `setSurrogateProductTemplate` never fired and every default the product had was
      // wiped while the save reported success. Pruned to the ids the recompile still emits,
      // by the same `paramKeysOf` the save prunes with, so a figure under a step this shape
      // no longer has is not handed back to be refused as `unknown_param_key`.
      compiled:
        template === null
          ? null
          : (this.compiledWithStoredFigures(template, row.incomeRule) as never),
      advanced: template === null && row.incomeRule !== null,
    };
  }

  /**
   * What a form WOULD compile to, written nowhere.
   *
   * The product page edits the calculation and its default figures on one screen, and a
   * figure box only exists for a step the compile emits — so after every change to the form
   * the screen needs the new step list before Save. This is that read: the same validation of
   * the form, the same compile, the figures it was sent (or the stored ones) pruned to the
   * ids the new shape still has. No orphan check and no rule validation: nothing is stored,
   * and the save runs both.
   */
  async previewSurrogateProductTemplate(
    key: string,
    dto: SetSurrogateProductTemplateDto,
  ): Promise<{ compiled: IncomeAssumptionConfig }> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);
    const template = dto.template as unknown as ProductTemplate;
    const shapeProblem = validateTemplate(template);
    if (shapeProblem) {
      throw new ProductTemplateInvalidException({
        reason: shapeProblem.reason,
        ...(shapeProblem.detail !== undefined ? { detail: shapeProblem.detail } : {}),
      });
    }
    const figures = (dto.stepParams ?? row.incomeRule?.stepParams ?? null) as
      | IncomeAssumptionConfig['stepParams']
      | null;
    return {
      compiled: this.compiledWithStoredFigures(template, {
        ...(row.incomeRule ?? {}),
        stepParams: figures ?? undefined,
      } as IncomeAssumptionConfig),
    };
  }

  /**
   * The form's shape, carrying the product's own stored figures.
   *
   * Kept as its own function because the pruning is the load-bearing half and it is the same
   * rule the save applies: a figure filed under a step the recompiled shape no longer emits
   * is `unknown_param_key` the moment it is posted back, so it is dropped here rather than
   * shown in a box the operator cannot save.
   */
  private compiledWithStoredFigures(
    template: ProductTemplate,
    stored: IncomeAssumptionConfig | null,
  ): IncomeAssumptionConfig {
    const shape = compileTemplate(template);
    const surviving = new Set(paramKeysOf(shape));
    const figures = Object.fromEntries(
      Object.entries((stored?.stepParams ?? {}) as Record<string, unknown>).filter(([id]) =>
        surviving.has(id),
      ),
    );
    return {
      ...(shape as unknown as IncomeAssumptionConfig),
      ...(Object.keys(figures).length > 0 ? { stepParams: figures } : {}),
    } as unknown as IncomeAssumptionConfig;
  }

  /**
   * Save the form, and the calculation it compiles to.
   *
   * Mirrors `setSurrogateProductIncomeRule` step for step, with ONE refusal it does not
   * have and cannot: recompiling a changed form can stop emitting a step, and every figure a
   * bank filed under that id is then orphaned — the program still reads as configured and
   * quotes nothing. The raw path cannot hit that, because there the operator is looking at
   * the step list they are editing; here they are looking at three plain questions and have
   * no way to know that unticking one takes a table with it.
   *
   * So the orphan check runs BEFORE anything is written, and the refusal names the programs.
   */
  async setSurrogateProductTemplate(
    key: string,
    dto: SetSurrogateProductTemplateDto,
    actor: { id: string; sourceIp: string | null },
  ): Promise<SurrogateProductDetailDto> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);

    // ADVANCED IS ONE-WAY, and this is the other half of it.
    //
    // A product whose calculation was written in the raw step editor holds no form, and a
    // form cannot describe it — that is why using the editor cleared it. Accepting one here
    // would let three plain answers silently REPLACE a hand-authored pipeline that some bank
    // is quoting from, with nothing on either screen saying a shape had changed.
    //
    // A product that has never had a calculation at all is NOT this state: it has no rule to
    // lose, and it is exactly the product the form is for.
    if (row.templateSpec === null && row.incomeRule !== null) {
      throw new ProductTemplateNotEditableException({ key });
    }

    const template = dto.template as unknown as ProductTemplate;
    const shapeProblem = validateTemplate(template);
    if (shapeProblem) {
      throw new ProductTemplateInvalidException({
        reason: shapeProblem.reason,
        ...(shapeProblem.detail !== undefined ? { detail: shapeProblem.detail } : {}),
      });
    }

    // The compile produces the SHAPE. The catalog's own default figures are carried across
    // it, pruned to the ids the new shape still has.
    //
    // Without this every save of the form would blank them: `compileTemplate` returns steps
    // and no `stepParams`, so storing its output verbatim throws away every default the
    // product had. Pruned rather than kept whole, because a figure filed under a step the
    // shape no longer emits is `unknown_param_key` on the very next validation.
    //
    // The BANKS' figures are protected differently — by refusing the save outright — because
    // the operator can see and re-enter these, and cannot see theirs.
    const compiledShape = compileTemplate(template);
    const surviving = new Set(paramKeysOf(compiledShape));
    const incomingFigures = (dto.stepParams ?? row.incomeRule?.stepParams ?? {}) as Record<
      string,
      unknown
    >;
    const stepParams = Object.fromEntries(
      Object.entries(incomingFigures).filter(([id]) => surviving.has(id)),
    );

    const compiled = {
      ...compiledShape,
      ...(Object.keys(stepParams).length > 0 ? { stepParams } : {}),
    } as unknown as IncomeAssumptionConfig;

    // The compiled rule goes through the SAME validation a hand-authored one does. A form
    // that produced a rule the platform would refuse from the raw editor would be a second,
    // laxer door into the same table.
    const violation = await validateIncomeRule(compiled, this.incomeRuleContext(), {
      figuresRequired: false,
    });
    if (violation) throw incomeRuleException(violation);

    await this.assertNoOrphanedFigures(key, compiled);
    await this.assertNoRedefinedFigures(key, row.templateSpec, compiled);

    // Same two-hop proof-change refusal as the raw path: a bank's stored table is keyed by
    // the proof it was written against. A form always compiles to `steps`, so this only ever
    // fires on a product moving off a single-fact rule onto one.
    const affected = await this.programsReadingProduct(key);
    const proofChanged = (row.incomeRule?.strategy ?? null) !== (compiled.strategy ?? null);
    if (proofChanged && affected.length > 0) {
      throw new IncomeProofInUseException({ programNameKey: key, programCodes: affected });
    }

    const valueSources = this.resolveRuleValueSources(
      dto.valueSources,
      row.valueSources,
      compiled,
      row.incomeRule,
      row.planDefaults,
      row.iScoreDefaults,
    );

    await this.enums.setSurrogateProductIncomeRule(key, compiled, valueSources, actor.id, template);
    await this.audit.create({
      actorId: actor.id,
      targetId: null,
      bankProgramId: null,
      eventType: AuditEventType.PLATFORM_ENUMERATION_UPDATED,
      sourceIp: actor.sourceIp,
      payload: {
        type: 'surrogate_product',
        key,
        id: row.id,
        changes: {
          template: {
            // The strategy either side, so the audit trail reads the same whether the
            // calculation was authored here or in the raw editor.
            before: row.incomeRule?.strategy ?? null,
            after: compiled.strategy ?? null,
            fromAdvanced: row.templateSpec === null && row.incomeRule !== null,
            figuresChanged: stableJson(row.templateSpec ?? null) !== stableJson(template),
          },
        },
      },
    });

    return this.getSurrogateProduct(key);
  }

  /**
   * The estimate markers to store, for any write of a catalog-side rule.
   *
   * ABSENT means "not touching them"; an explicit map REPLACES. That asymmetry is
   * load-bearing: neither the product screen nor the form has a control that marks a figure,
   * so reading an omitted field as an empty set would wipe every marker the first time
   * anybody saved a table.
   *
   * A marker is kept only when the new rule still has that path. One that survived the
   * PREVIOUS rule is accepted without being kept, so a caller echoing back what it read is
   * not refused for a path this write happens to remove.
   */
  private resolveRuleValueSources(
    submittedRaw: Record<string, 'team_estimated'> | undefined,
    stored: Record<string, 'team_estimated'> | null | undefined,
    rule: IncomeAssumptionConfig | null,
    previousRule: IncomeAssumptionConfig | null,
    /**
     * The product's stored PLAN tables, when this is a product write.
     *
     * They are written by a DIFFERENT endpoint, so the markers that describe them and the
     * tables themselves never arrive in the same request — which is why the allowed set is
     * built from what is STORED rather than from anything submitted here. A catalog NAME
     * passes `undefined`: a name has no plan tables of its own.
     */
    plans?: unknown,
    /** The product's stored I-Score tiers — another endpoint's table, exactly like `plans`. */
    iScore?: unknown,
  ): Record<string, 'team_estimated'> {
    const stating = submittedRaw !== undefined;
    const submitted = submittedRaw ?? stored ?? {};
    const planPaths = [...catalogPlanDefaultsPaths(plans), ...catalogIScoreDefaultsPaths(iScore)];
    const allowed = new Set([...catalogIncomeRulePaths(rule), ...planPaths]);
    const previously = new Set([...catalogIncomeRulePaths(previousRule), ...planPaths]);

    for (const [path, value] of Object.entries(submitted)) {
      if (value !== 'team_estimated') {
        if (!stating) continue;
        throw new ValueSourceValueInvalidException({ path, value: String(value) });
      }
      if (stating && !allowed.has(path) && !previously.has(path)) {
        throw new ValueSourcePathUnknownException({ path });
      }
    }

    const valueSources: Record<string, 'team_estimated'> = {};
    for (const path of Object.keys(submitted)) {
      if (allowed.has(path)) valueSources[path] = 'team_estimated';
    }
    return valueSources;
  }

  /**
   * Refuse a recompile that would throw away figures a bank has already typed.
   *
   * The single most dangerous thing about compiling a form: a bank's numbers and its
   * estimated-value markers are keyed by STEP ID, so a step that stops being emitted takes
   * them with it silently — the program still looks configured, and quotes nothing or quotes
   * off a different derivation.
   *
   * Refused rather than reconciled. Moving the figures for the operator would be guessing
   * which new box a number belonged in, and guessing wrong here is a wrong quote frozen onto
   * an immutable offer (Principle I).
   */
  /**
   * Refuse a save that would read a bank's figures against a different calculation.
   *
   * The orphan check catches a box that disappears; this one catches a box that stays but
   * changes meaning — a way removed from the middle (the next way inherits its slot), or a way
   * re-pointed at another question or method. Compared step by step against what the STORED
   * form compiles to, and only for boxes some bank program has actually filled.
   */
  private async assertNoRedefinedFigures(
    key: string,
    stored: ProductTemplate | null,
    compiled: IncomeAssumptionConfig,
  ): Promise<void> {
    if (stored === null) return;
    const meaning = (rule: unknown): Map<string, string> => {
      const r = rule as { steps?: Array<Record<string, unknown>>; gates?: Array<Record<string, unknown>> };
      const out = new Map<string, string>();
      for (const item of [...(r.steps ?? []), ...(r.gates ?? [])]) {
        const { id, reasonCode: _reason, ...rest } = item as { id: string; reasonCode?: unknown };
        // Branch labels are names, not meaning: renaming a group keeps its figures right.
        delete (rest as Record<string, unknown>).branchLabels;
        delete (rest as Record<string, unknown>).rowLabels;
        out.set(id, JSON.stringify(rest, Object.keys(rest).sort()));
      }
      return out;
    };
    const before = meaning(compileTemplate(stored));
    const after = meaning(compiled);
    const changed = new Set(
      [...after.keys()].filter((id) => before.has(id) && before.get(id) !== after.get(id)),
    );
    if (changed.size === 0) return;
    const perProgram = await this.enums.programFigureKeysUnderProduct(key);
    const programCodes: string[] = [];
    const keys = new Set<string>();
    for (const program of perProgram) {
      const hit = program.keys.filter((k) => changed.has(k));
      if (hit.length === 0) continue;
      programCodes.push(program.programCode);
      for (const k of hit) keys.add(k);
    }
    if (programCodes.length === 0) return;
    throw new ProductTemplateRedefinesFiguresException({
      programCodes,
      keys: [...keys].sort(),
    });
  }

  private async assertNoOrphanedFigures(
    key: string,
    compiled: IncomeAssumptionConfig,
  ): Promise<void> {
    const surviving = new Set(paramKeysOf(compiled));
    const perProgram = await this.enums.programFigureKeysUnderProduct(key);

    const programCodes: string[] = [];
    const lostKeys = new Set<string>();
    for (const program of perProgram) {
      const lost = program.keys.filter((k) => !surviving.has(k));
      if (lost.length === 0) continue;
      programCodes.push(program.programCode);
      for (const k of lost) lostKeys.add(k);
    }
    if (programCodes.length === 0) return;
    throw new ProductTemplateOrphansFiguresException({
      programCodes,
      lostKeys: [...lostKeys].sort(),
    });
  }

  /**
   * Every bank program reachable through a surrogate product: product → linked names →
   * programs. The set a proof change would break.
   */
  /**
   * Switch a surrogate product ON or OFF — the operator's one lifecycle action on a product.
   *
   * DELEGATES to the enumerations admin service rather than writing the row here, so the
   * audit event, the cache invalidation and the remaining retire guards stay one
   * implementation. This method exists for the KEY: every other product route is keyed, the
   * registry id is not on any product DTO, and leaking it into the screens would be a second
   * way to address the same object.
   *
   * NO REFUSAL when catalog names still link to it. That is the gesture: the calculation is
   * withheld and every program reachable through those names comes back LISTED with
   * `SURROGATE_PRODUCT_RETIRED`. The consequence is stated on the screen beforehand, against
   * the same names-and-program-codes walk `getSurrogateProduct` returns.
   *
   * A CAP-ONLY product has no calculation to withhold — it asks its question and each bank
   * states the maximum for the answer on its own program — so switching one off deactivates
   * the FACTS only it asks for. The applicant's answer stops being emitted, and the bank's
   * cap table then takes the `onNoMatch` branch the bank itself chose. Read from the
   * blueprint, not from `surrogateProductKey`: a cap blueprint creates no product row for
   * its facts to be filed under, so on a real database they are filed under nothing and an
   * ownership-keyed flip is inert — measured. Shared facts are excluded, so turning off the
   * school-type CAP cannot stop the school-stage CEILING reading the same answer.
   *
   * A rule product's facts are deliberately NOT touched. Its rule is withheld instead, and
   * flipping its facts as well would overwrite a per-fact state an operator may have set by
   * hand — two authorities for one switch.
   */
  async setSurrogateProductActive(
    key: string,
    active: boolean,
    actor: { id: string; sourceIp: string | null },
  ): Promise<{ key: string; active: boolean; factsChanged: string[] }> {
    const row = await this.enums.findSurrogateProduct(key);
    if (!row) throw await this.surrogateProductNotFound(key);

    // Going live is refused while the product could not quote a figure: a product an
    // operator creates starts OFF (v33.0.0), and this is what keeps a half-built one off.
    // Switching OFF is never refused — it is how a product is stopped.
    if (active) {
      const notReady = await this.surrogateProductNotReady(key);
      if (notReady.length > 0) {
        throw new DomainException(ERROR_CODES.SURROGATE_PRODUCT_NOT_READY, {
          key,
          reasons: notReady,
        });
      }
    }

    await this.enumsAdmin.update(
      row.id,
      { active },
      { staffId: actor.id, sourceIp: actor.sourceIp },
    );

    // A cap-only product's switch also stops its answer being read. A seeded one names its
    // facts through its blueprint; one an operator created (v33.1.0) through its asks — only
    // the facts no other product asks, so a shared answer is never taken from another product.
    let capFacts: readonly string[] = [];
    if (isCapOnlyProductKey(key)) {
      capFacts = exclusiveFactKeysOf(key);
    } else if (row.capOnly) {
      const own = (await this.productAsks.asksFor(key)).map((ask) => ask.factKey);
      const asking = await this.productAsks.asksForFacts(own);
      capFacts = own.filter((factKey) => (asking.get(factKey) ?? []).every((p) => p === key));
    }
    const factsChanged = isCapOnlyProduct(row)
      ? await this.enumsAdmin.setFactsActive(capFacts, active, {
          staffId: actor.id,
          sourceIp: actor.sourceIp,
        })
      : [];

    return { key, active, factsChanged };
  }

  private async programsReadingProduct(key: string): Promise<string[]> {
    const names = await this.enums.programNamesLinkedTo(key);
    const perName = await Promise.all(names.map((n) => this.enums.programsUnderName(n)));
    return perName.flat().map((p) => p.programCode);
  }

  /** The 404 for a product key nobody has, naming what would have worked. */
  private async surrogateProductNotFound(key: string): Promise<SurrogateProductNotFoundException> {
    const all = await this.enums.listSurrogateProducts();
    return new SurrogateProductNotFoundException({
      key,
      activeKeys: all.filter((p) => p.active).map((p) => p.key),
    });
  }

  private async toProgramNameIncomeRuleResponse(
    name: ProgramNameIncomeRuleRow,
    programs?: ProgramUnderName[],
  ): Promise<ProgramNameIncomeRuleResponseDto> {
    const under = programs ?? (await this.enums.programsUnderName(name.key));

    // Read whole, not just by key: `incomeRule` on a LINKED name is NULL, so a screen
    // handed only the key would have nothing to render for the product it is selling.
    // A dangling link resolves to `null` here and the screen says the calculation is
    // missing — which is true, and better than rendering an empty rule as a real one.
    const linked = name.surrogateProductKey || null;
    const [product, productRow] = await Promise.all([
      linked === null ? Promise.resolve(null) : this.enums.findSurrogateProduct(linked),
      this.surrogateProductMeta(linked),
    ]);

    // The debt burden (v37.7.0): the name's own caps, the catalog's as a program mirrors
    // them, and every program under the name by whose caps it holds.
    const catalogDbr = linked === null ? name.dbrDefaults : (product?.dbrDefaults ?? null);
    const dbrRows = await this.repo.dbrSourcesUnderName(name.key);

    return {
      programNameKey: name.key,
      labelAr: name.labelAr,
      labelEn: name.labelEn,
      dbrDefaults: name.dbrDefaults,
      catalogDbr: statesCatalogDbr(catalogDbr) ? catalogDbr : null,
      dbrPrograms: {
        following: dbrRows
          .filter((r) => dbrSourceOf(r.dbrSource) === 'catalog')
          .map((r) => r.programCode),
        own: dbrRows.filter((r) => dbrSourceOf(r.dbrSource) === 'own').map((r) => r.programCode),
      },
      // Normalized on the way OUT, like a program's rule, so the screen's marker paths
      // address the same shape the engine reads.
      incomeRule: name.incomeRule === null ? null : normalizeIncomeAssumption(name.incomeRule),
      valueSources: name.valueSources,
      programs: under.map((p) => ({
        programCode: p.programCode,
        friendlyName: p.friendlyName,
        friendlyNameAr: p.friendlyNameAr,
        bankNameEn: p.bankNameEn,
        bankNameAr: p.bankNameAr,
        ownAmounts: p.ownAmounts,
        ownTenor: p.ownTenor,
        ownIScoreTiers: p.ownIScoreTiers,
        ownLoanAmounts: p.ownLoanAmounts,
        ownRate: p.ownRate,
        followsPlans: p.followsPlans,
      })),
      surrogateProduct:
        product === null || productRow === null
          ? null
          : {
              key: product.key,
              labelAr: product.labelAr,
              labelEn: product.labelEn,
              active: productRow.active,
              incomeRule:
                product.incomeRule === null ? null : normalizeIncomeAssumption(product.incomeRule),
              // Resolved off the blueprint registry on every read, never off the row: the
              // file that declares the grid is its one authority, and a column beside it
              // would be free to disagree. `templateSpec.blueprintKey` is the fallback for a
              // product an operator renamed — on a seeded row the key IS the blueprint key.
              cap: capShapeOf(product.key, product.templateSpec?.blueprintKey) ?? null,
              capDefaults: product.capDefaults,
              // The product's DBR caps — the catalog's for this name (`catalogDbr` above),
              // mirrored into every program under it that follows the catalog (v37.7.0).
              dbrDefaults: product.dbrDefaults,
              // What a program under this name falls back to when it states no duration of
              // its own. The bank wizard renders it read-only in that state and offers to
              // copy it, exactly as it does the product's I-Score tiers.
              tenorDefaults: product.tenorDefaults,
              // The same, for the SIZE: a program under this name that states no amounts
              // lends between these, and the wizard renders that state as a statement.
              loanAmountDefaults: product.loanAmountDefaults,
              // The PRICE a program under this name is quoted at when it states none of its
              // own — which is what the wizard renders in place of the rate card it lost.
              rateDefaults: product.rateDefaults,
              planDefaults: product.planDefaults,
              // The I-Score TIERS a program under this name falls back to when it states
              // none. The wizard renders that state as a statement and offers to copy them,
              // exactly as it does the duration two fields up.
              iScoreDefaults: product.iScoreDefaults,
            },
    };
  }

  /**
   * A product's list-level metadata (its `active` flag), which the rule row does not carry.
   *
   * Separate read rather than widening `ProgramNameIncomeRuleRow`: `active` is a property
   * of the registry VALUE, not of the calculation it holds, and the rule row is shared with
   * `program_name` where the flag means something different.
   */
  private async surrogateProductMeta(key: string | null): Promise<{ active: boolean } | null> {
    if (key === null) return null;
    const all = await this.enums.listSurrogateProducts();
    return all.find((p) => p.key === key) ?? null;
  }

  // --- INCOME RULE CHECK (feature 011, US3) --------------------------------

  /**
   * Run a sample applicant against the ON-SCREEN income rule (FR-026 – FR-031).
   *
   * Persists NOTHING — no application, no lead, no offer (FR-029).
   *
   * The parity guarantee (FR-030 / SC-007) is STRUCTURAL, not asserted: this loads
   * the saved program's snapshot, overlays only the draft `incomeAssumption`, and
   * calls the SAME `quoteProgram` the admin simulator and the customer preview call.
   * Any second implementation of "income → DBR → affordable installment → max loan"
   * would be a divergence waiting to happen — v13.0.0 recorded that lesson when
   * preview and apply derived the asked set differently.
   */
  async checkIncomeRule(
    programCode: string,
    dto: IncomeRuleCheckDto,
  ): Promise<IncomeRuleCheckResponseDto> {
    const program = await this.repo.findByProgramCode(programCode);
    if (!program) throw new BankProgramNotFoundException({ programCode });
    return this.runIncomeRuleCheck(program, dto);
  }

  /**
   * The same check with no saved program behind it — the CREATE wizard's panel.
   *
   * The wizard used to render the panel and disable its button, because the check needs a
   * rate and a term and there was no row to read them from. So the operator typed an entire
   * grade table and could not learn what it paid until after saving it — which is the one
   * moment the rule stops being cheap to get wrong.
   *
   * The draft's four blobs stand in for the row, and go through `toBankProgramSnapshot` like
   * any other program: a second snapshot builder is exactly the divergence the parity note
   * on `runIncomeRuleCheck` is about, so the draft is shaped INTO a row rather than mapped
   * around one. Nothing is persisted, here or anywhere on this path.
   */
  async checkIncomeRuleDraft(dto: IncomeRuleDraftCheckDto): Promise<IncomeRuleCheckResponseDto> {
    const p = dto.program;
    const draftRow = {
      // Identity a quote never reads, but the snapshot type requires. Named rather than
      // blanked so anything that does surface one of these in a log says "draft" out loud.
      id: DRAFT_PROGRAM_SENTINEL,
      programCode: DRAFT_PROGRAM_SENTINEL,
      bankName: DRAFT_PROGRAM_SENTINEL,
      friendlyName: DRAFT_PROGRAM_SENTINEL,
      bank: null,
      version: 0,
      createdAt: new Date(0),
      requiredDocuments: [],
      performanceCriteria: null,
      programNameKey: p.programNameKey ?? null,
      programType: p.programType,
      productCategory: p.productCategory,
      isShariaCompliant: p.isShariaCompliant ?? false,
      active: true,
      tenor: p.tenor,
      loanLimits: p.loanLimits,
      pricing: p.pricing,
      eligibility: p.eligibility,
      fees: p.fees,
      // Replaced by the draft rule inside `runIncomeRuleCheck` — supplied only so the
      // mapper has the field it expects.
      incomeAssumption: dto.incomeAssumption,
    };
    return this.runIncomeRuleCheck(
      draftRow as unknown as Parameters<typeof toBankProgramSnapshot>[0],
      dto,
    );
  }

  private async runIncomeRuleCheck(
    program: Parameters<typeof toBankProgramSnapshot>[0],
    dto: {
      incomeAssumption: IncomeRuleCheckDto['incomeAssumption'];
      sample: IncomeRuleCheckDto['sample'];
    },
  ): Promise<IncomeRuleCheckResponseDto> {
    // The catalog's figures are merged into the DRAFT before anything reads it. A
    // draft on `amounts: 'catalog'` carries no table of its own, so validating or
    // quoting it as sent would report `rule_unconfigured` for a program that is in
    // fact configured — the panel would fail on exactly the setup the screen defaults
    // to. Merged here rather than in the mapper because the mapper's copy is discarded:
    // the draft REPLACES `incomeAssumption` on the snapshot two statements down.
    const catalogRules = await this.enums.programNameIncomeRules();
    const catalogResolution =
      program.programNameKey === null ? undefined : catalogRules.get(program.programNameKey);
    const draft = normalizeIncomeAssumption(
      effectiveIncomeRule(
        dto.incomeAssumption as unknown as IncomeAssumptionConfig,
        catalogRuleOf(catalogResolution),
      ),
    );
    // The SAME validator the save path runs, with the SAME product scoping. A rule that could
    // not be saved must not silently "work" here, or the panel would be reassuring the admin
    // about a configuration the server is about to reject (contracts § 2).
    const productKey = productKeyOf(catalogResolution);
    const violation = await validateIncomeRule(
      draft,
      this.incomeRuleContext(),
      productKey === undefined ? {} : { surrogateProductKey: productKey },
    );
    if (violation) throw incomeRuleException(violation);

    const snapshot: BankProgramSnapshot = {
      // The catalog map IS passed, even though the income rule the mapper resolves from it
      // is replaced by the draft below. It is not redundant work: the map also carries the
      // product's default DURATION, and the comment under the overlay is the reason that
      // matters — tenor stays as SAVED here, so a program that states none of its own and
      // reads the product's would otherwise reach `quoteProgram` with no term at all and
      // the panel would report `tenor.maxMonths` at a program that is correctly set up.
      ...toBankProgramSnapshot(program, catalogRules),
      // The overlay, and the ONLY thing overlaid: pricing, fees, tenor, limits and
      // the DBR band table all stay as saved, so the figures the panel shows are this
      // program's figures rather than a hypothetical program's.
      incomeAssumption: draft,
      // Forced so an INACTIVE program can still be checked. An admin configures a
      // rule precisely while the program is off — refusing to check it then would
      // make the panel useless exactly when it is needed (and `quoteProgram` does
      // not read `active` anyway; this keeps the snapshot honest).
      active: true,
      // Feature 011 exists for surrogate rules, and `quoteProgram` only consults the
      // rule for this type. Checking a rule on a program still typed `income_proof`
      // must show what the rule DOES, not what the program's type currently ignores —
      // the mis-typed seeds are exactly that case, and the save path already warns
      // about it separately.
      programType: 'income_surrogate',
    };

    const profile = this.sampleProfile(dto.sample, draft.strategy);
    // Resolved once and handed to the quote. The panel reports the provenance AND the
    // figures, and running the resolver twice over the same draft is both wasted work
    // (it re-normalizes the blob and re-resolves the DBR cap) and a second chance for
    // the two halves of one screen to disagree.
    // A product rule may ask a lookup value for its registry parent (a compound's
    // category). Read here so the panel reproduces exactly what a quote would do — the
    // panel is the operator's only way to see a `factParentTable` step resolve, and a panel
    // that skipped the map would report `no_matching_row` for a correctly configured rule.
    const parentKeyByValue = groupsFor(snapshot, await this.enums.enumerationParentKeys());
    const resolution = resolveAssumedIncome({
      profile,
      income: draft,
      eligibility: snapshot.eligibility,
      programBankName: snapshot.bankName,
      parentKeyByValue,
    });
    const outcome = quoteProgram({
      profile,
      program: snapshot,
      incomeResolution: resolution,
      parentKeyByValue,
    });

    if (!outcome.ok) {
      return {
        // `null`, never `'0'` (FR-031).
        resolvedIncomeEGP: null,
        origin: resolution.origin,
        ...(resolution.unresolvedReason ? { unresolvedReason: resolution.unresolvedReason } : {}),
        dbrCapPercent: resolution.dbrCapPercent.toFixed(4),
        dbrCapSource: resolution.dbrCapSource,
        affordableInstallmentEGP: null,
        estimatedLoanAmountEGP: null,
        qualifies: false,
        unavailableReason: outcome.unavailable.reason,
        ...(resolution.matchedRow ? { matchedRow: resolution.matchedRow } : {}),
      };
    }

    const { quote } = outcome;
    // The most this income supports at this program's cap, from the quote's own
    // figures: income × cap ÷ 100 − obligations. Not a second formula — the same
    // expression `quoteProgram` uses internally to decide whether to shrink an offer.
    const affordableInstallment = quote.recognisedIncomeEGP
      .mul(quote.dbrCapPercent)
      .div(100)
      .minus(profile.obligations.existingMonthlyObligationsEGP);

    return {
      resolvedIncomeEGP: quote.recognisedIncomeEGP.toFixed(2),
      origin: quote.incomeResolution?.origin ?? resolution.origin,
      dbrCapPercent: quote.dbrCapPercent.toFixed(4),
      dbrCapSource: quote.dbrCapSource,
      affordableInstallmentEGP: affordableInstallment.greaterThan(0)
        ? affordableInstallment.toFixed(2)
        : '0.00',
      estimatedLoanAmountEGP: quote.maxAffordableAmountEGP.toFixed(2),
      // Derived from the quote's OWN figures only — no eligibility rule is consulted,
      // so gating cannot re-enter the platform through this panel (FR-027, A33).
      // `offeredAmountEGP` is what the applicant would actually be offered after the
      // program ceiling and the affordability loop; if it still covers what they
      // asked for, the rule supports the request.
      qualifies:
        quote.offeredAmountEGP.greaterThan(0) &&
        quote.cashToCustomerEGP.greaterThanOrEqualTo(profile.requestedAmountEGP),
      ...(quote.incomeResolution?.matchedRow
        ? { matchedRow: quote.incomeResolution.matchedRow }
        : resolution.matchedRow
          ? { matchedRow: resolution.matchedRow }
          : {}),
    };
  }

  /**
   * The sample applicant, as an `ApplicantProfile`.
   *
   * Every fact is passed through EXACTLY as typed — the panel is a dry run of what a
   * real applicant would get, so approximating here would make FR-030 parity a
   * coincidence. Absent facts stay `undefined`, which is what lets an admin
   * deliberately reproduce the `SURROGATE_FACT_MISSING` outcome.
   */
  private sampleProfile(sample: IncomeRuleCheckDto['sample'], strategy: string): ApplicantProfile {
    const dec = (v?: string): Decimal | undefined => (v !== undefined ? new Decimal(v) : undefined);
    // A registry fact's sample answer lands under the key the RULE reads, and only
    // there. The shape is decided by what parses, not by a second lookup of the fact's
    // bound question: the resolver reads a choice or a number, and a value that is a
    // clean decimal is a number by every reading either side could make.
    const factKey = factKeyOf(strategy);
    const factValue = sample.factValue;
    const singleFact =
      factKey !== null && factValue !== undefined && factValue !== ''
        ? { [factKey]: sampleFactValue(factValue) }
        : undefined;

    // A STEP PIPELINE reads many facts, so the panel sends them by key. Merged with the
    // single-fact field rather than replacing it: an eleven-method rule reads exactly one
    // fact and its form should not start asking for a key. The keyed map wins on a clash —
    // it is the more specific statement, and the only one that can name what it means.
    const keyedFacts = Object.entries(sample.facts ?? {}).flatMap(([key, raw]) =>
      raw === undefined || raw === '' ? [] : [[key, sampleFactValue(raw)] as const],
    );
    const surrogateFacts =
      singleFact === undefined && keyedFacts.length === 0
        ? undefined
        : { ...(singleFact ?? {}), ...Object.fromEntries(keyedFacts) };
    return {
      age: sample.age,
      loanPurpose: 'personal',
      requestedAmountEGP: new Decimal(sample.requestedAmountEGP),
      preferredTenorMonths: sample.tenorMonths,
      priority: 'lowest_installment',
      employment: {
        employmentType: 'salaried',
        monthlyNetSalaryEGP: new Decimal(sample.declaredMonthlySalaryEGP ?? '0'),
        monthsInJob: sample.monthsInJob ?? 0,
        yearsInPractice: sample.yearsInPractice,
        professorRank: sample.professorRank,
        militaryGrade: sample.militaryGrade,
        salaryTransferType: 'payroll',
        companyName: '',
        companyType: '',
      },
      obligations: {
        existingMonthlyObligationsEGP: new Decimal(sample.existingMonthlyObligationsEGP),
        hasCurrentLoan: new Decimal(sample.existingMonthlyObligationsEGP).greaterThan(0),
        hasPreviousRejection: false,
      },
      assets: {
        cdAtABKValueEGP: dec(sample.cdValueEGP),
        totalDepositsAtABKValueEGP: dec(sample.totalDepositsEGP),
        bankStatementBalanceEGP: dec(sample.bankStatementBalanceEGP),
        creditCardLimitEGP: dec(sample.creditCardLimitEGP),
        carInstallmentEGP: dec(sample.carInstallmentEGP),
        autoLoanAtOtherBankEGP: dec(sample.carLoanAmountEGP),
      },
      ...(surrogateFacts ? { surrogateFacts } : {}),
    };
  }

  // --- TOGGLE (US3) --------------------------------------------------------

  async toggle(
    programCode: string,
    active: boolean,
    version: number,
    actor: { id: string; sourceIp: string | null },
  ): Promise<BankProgramResponseDto> {
    const existing = await this.repo.findByProgramCode(programCode);
    if (!existing) {
      throw new BankProgramNotFoundException({ programCode });
    }

    // FR-033's estimated-value block is GONE, by decision.
    //
    // It refused to put a program live while any of its numbers was marked "the team
    // guessed this". The marker was only ever settable on the income-rule tables, and
    // that control has been removed from both screens — so the gate could no longer be
    // cleared by anyone, and the three programs still carrying a stored marker would
    // have been frozen off air permanently.
    //
    // The column, the DTO field and the path validator all stay, so restoring this is a
    // UI change rather than a migration. `PROGRAM_HAS_ESTIMATED_VALUES` keeps its entry
    // in both locale dictionaries for the same reason.
    if (active) {
      await this.assertActivatable(existing);
    }

    const before = existing.active;
    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await this.repo.toggleWithVersion(existing.id, version, active, actor.id);
      if (!next) {
        const fresh = await this.repo.findByProgramCode(programCode);
        throw new ConflictStaleDataException({
          submittedVersion: version,
          currentVersion: fresh?.version ?? -1,
        });
      }
      await this.audit.create(
        {
          actorId: actor.id,
          targetId: null,
          bankProgramId: next.id,
          eventType: AuditEventType.BANK_PROGRAM_TOGGLED,
          sourceIp: actor.sourceIp,

          payload: {
            programCode: next.programCode,
            before: before ? 'active' : 'inactive',
            after: next.active ? 'active' : 'inactive',
          },
        },
        tx,
      );
      return next;
    });
    const deprecatedKeys = await this.collectDeprecatedKeys(updated);
    return this.toResponse(updated, deprecatedKeys);
  }

  // --- DELETE (US5) --------------------------------------------------------

  async deleteByCode(
    programCode: string,
    actor: { id: string; sourceIp: string | null },
  ): Promise<void> {
    const program = await this.repo.findByProgramCode(programCode);
    if (!program) {
      throw new BankProgramNotFoundException({ programCode });
    }
    const offers = await this.repo.countOffersReferencing(programCode);
    if (offers > 0) {
      throw new BankProgramHasOffersException({ programCode, offerCount: offers });
    }
    await this.prisma.$transaction(async (tx) => {
      await this.audit.create(
        {
          actorId: actor.id,
          targetId: null,
          bankProgramId: null,
          eventType: AuditEventType.BANK_PROGRAM_DELETED,
          sourceIp: actor.sourceIp,

          payload: {
            programCode: program.programCode,
            friendlyName: program.friendlyName,
            bankName: program.bankName,
            deletedAt: new Date().toISOString(),
          },
        },
        tx,
      );
      await this.repo.delete(program.id);
    });
  }

  // --- Deprecated-key surface (FR-010c) ------------------------------------

  private async countDeprecatedKeys(
    program: Awaited<ReturnType<BankProgramRepository['create']>>,
  ): Promise<number> {
    const keys = await this.collectDeprecatedKeys(program);
    return keys.length;
  }

  private async collectDeprecatedKeys(
    program: Awaited<ReturnType<BankProgramRepository['create']>>,
  ): Promise<DeprecatedKeyDescriptor[]> {
    const found: DeprecatedKeyDescriptor[] = [];
    const checks: Array<{
      fieldPath: string;
      key: string;
      type: Parameters<PlatformEnumerationsRepository['isDeprecatedMember']>[0];
    }> = [];

    const tenor = program.tenor as {
      maxMonthsByEmploymentType?: Record<string, number>;
    } | null;
    if (tenor?.maxMonthsByEmploymentType) {
      for (const k of Object.keys(tenor.maxMonthsByEmploymentType)) {
        checks.push({
          fieldPath: `tenor.maxMonthsByEmploymentType.${k}`,
          key: k,
          type: 'employment_type',
        });
      }
    }

    const ll = program.loanLimits as Record<string, unknown> | null;
    if (ll && typeof ll === 'object') {
      for (const dim of [
        'maxByPropertyType',
        'maxByTransferType',
        'maxByEmploymentType',
      ] as const) {
        const map = ll[dim] as Record<string, string> | undefined;
        if (!map) continue;
        const type = (
          {
            maxByPropertyType: 'property_type',
            maxByTransferType: 'transfer_type',
            maxByEmploymentType: 'employment_type',
          } as const
        )[dim];
        for (const k of Object.keys(map)) {
          checks.push({ fieldPath: `loanLimits.${dim}.${k}`, key: k, type });
        }
      }
    }

    for (const c of checks) {
      if (await this.enums.isDeprecatedMember(c.type, c.key)) {
        found.push({ fieldPath: c.fieldPath, key: c.key, enumerationType: c.type });
      }
    }

    return found;
  }
}

// --- Feature 011 — violation → typed exception -----------------------------

/**
 * One place mapping rule violations to typed exceptions, so the save path and the
 * US3 rule-check endpoint reject an identical draft identically. Two mappers would
 * be two vocabularies, and the panel's whole promise is that a rule which cannot be
 * saved does not silently "work" there (contracts § 2).
 */
function incomeRuleException(violation: IncomeRuleViolation): Error {
  switch (violation.kind) {
    case 'empty':
      return new IncomeRuleEmptyException({ strategy: violation.strategy });
    case 'incomeInvalid':
      return new IncomeRuleIncomeInvalidException({
        ...(violation.index !== undefined ? { index: violation.index } : {}),
        ...(violation.key !== undefined ? { key: violation.key } : {}),
        incomeEGP: violation.incomeEGP,
      });
    case 'duplicateKey':
      return new IncomeRuleDuplicateKeyException({ key: violation.key });
    case 'unknownKey':
      return new IncomeRuleUnknownKeyException({
        key: violation.key,
        registry: violation.registry,
        activeKeys: violation.activeKeys,
      });
    case 'bandsInvalid':
      return new IncomeRuleBandsInvalidException({
        index: violation.index,
        reason: violation.reason,
      });
    case 'dbrOverrideInvalid':
      return new IncomeRuleDbrOverrideInvalidException({ value: violation.value });
    case 'additionalIncomeInvalid':
      return new AdditionalIncomeInvalidException({
        reason: violation.reason,
        ...(violation.factKey !== undefined ? { factKey: violation.factKey } : {}),
        ...(violation.value !== undefined ? { value: violation.value } : {}),
      });
    case 'factUnavailable':
      return new IncomeRuleFactUnavailableException({
        factKey: violation.factKey,
        availableFacts: violation.availableFacts,
      });
    case 'incomeWayRequired':
      return new ProgramIncomeWayRequiredException({ wayIds: violation.wayIds });
    case 'incomeWayConflict':
      return new ProgramIncomeWayConflictException({
        wayId: violation.wayId,
        alsoFilled: violation.alsoFilled,
      });
    case 'incomeWayUnknown':
      return new ProgramIncomeWayUnknownException({
        wayId: violation.wayId,
        wayIds: violation.wayIds,
      });
    case 'productRuleInvalid':
      return new ProductRuleInvalidException({
        reason: violation.reason,
        ...(violation.stepId !== undefined ? { stepId: violation.stepId } : {}),
        ...(violation.gateId !== undefined ? { gateId: violation.gateId } : {}),
        ...(violation.detail !== undefined ? { detail: violation.detail } : {}),
      });
  }
}

/**
 * One sample answer, read as the resolver will read it.
 *
 * A clean decimal string is a NUMBER; anything else is an option code. Deciding here
 * rather than from the fact's bound question keeps the dry run a pure function of its
 * body — and the two cannot disagree in a way that matters: a numeric fact whose sample
 * is not a number resolves to `no_matching_band` either way, which is the honest answer
 * to "what does this rule do with that".
 */
function sampleFactValue(
  raw: string,
): { kind: 'choice'; optionCode: string } | { kind: 'numeric'; value: Decimal } {
  if (/^-?\d+(\.\d+)?$/.test(raw)) {
    return { kind: 'numeric', value: new Decimal(raw) };
  }
  return { kind: 'choice', optionCode: raw };
}

/**
 * Marker violation → its own typed exception.
 *
 * Two codes, not one: a path this program has never carried and a value that is not
 * `team_estimated` are different mistakes with different fixes, and collapsing them
 * told the admin to reload a program whose paths were all fine.
 */
function throwOnValueSourceViolation(violation: ValueSourceViolation | undefined): void {
  if (!violation) return;
  if (violation.kind === 'invalidValue') {
    throw new ValueSourceValueInvalidException({ path: violation.path, value: violation.value });
  }
  throw new ValueSourcePathUnknownException({ path: violation.path });
}

/** Warning → the `{ code, meta }` payload the admin resolves through i18n (A22). */
function toWarningPayload(warning: IncomeRuleWarning): {
  code: string;
  meta?: Record<string, unknown>;
} {
  switch (warning.kind) {
    case 'ruleIgnoredForProgramType':
      return {
        // Reuses the surrogate-binding code rather than minting a twelfth: both say
        // "this income rule will not be read as configured", and the meta's `reason`
        // is what tells the admin which fix applies.
        code: ERROR_CODES.SURROGATE_FACT_BINDING_MISSING,
        meta: {
          reason: 'rule_ignored_for_program_type',
          programType: warning.programType,
          productCategory: warning.productCategory,
          strategy: warning.strategy,
        },
      };
    case 'requiredDocumentsMissing':
      return {
        code: ERROR_CODES.SURROGATE_FACT_BINDING_MISSING,
        meta: { reason: 'required_documents_missing', missing: warning.missing },
      };
  }
}

// --- Optional documents ----------------------------------------------------

/**
 * v37.6.0 — the optional list as stored: de-duplicated, in the operator's order, and never a
 * key the required list already names (required wins — a paper cannot be both a condition of
 * sending and skippable). Dropped quietly rather than refused: the form cannot produce an
 * overlap, so one only arrives from a hand-written request, and "required" is the safe reading.
 */
function optionalDocumentsOf(dto: {
  requiredDocuments?: readonly string[];
  optionalDocuments?: readonly string[];
}): string[] {
  const required = new Set(dto.requiredDocuments ?? []);
  const out: string[] = [];
  for (const key of dto.optionalDocuments ?? []) {
    if (!required.has(key) && !out.includes(key)) out.push(key);
  }
  return out;
}

// --- Structural diff helper ------------------------------------------------

interface StructuralDiffEntry {
  fieldPath: string;
  before: unknown;
  after: unknown;
}

function computeStructuralDiff(
  before: Awaited<ReturnType<BankProgramRepository['create']>>,
  after: Awaited<ReturnType<BankProgramRepository['create']>>,
): StructuralDiffEntry[] {
  const entries: StructuralDiffEntry[] = [];
  const topLevelFields: Array<keyof typeof before> = [
    'bankName',
    'friendlyName',
    'friendlyNameAr',
    'programNameKey',
    'programType',
    'productCategory',
    'active',
    'operatorNotes',
  ];
  for (const f of topLevelFields) {
    if (before[f] !== after[f]) {
      entries.push({ fieldPath: String(f), before: before[f], after: after[f] });
    }
  }
  const jsonFields: Array<keyof typeof before> = [
    'operatorTips',
    'requiredDocuments',
    'optionalDocuments',
    'tenor',
    'loanLimits',
    'pricing',
    'eligibility',
    'performanceCriteria',
    'incomeAssumption',
    'fees',
  ];
  for (const f of jsonFields) {
    const a = JSON.stringify(before[f]);
    const b = JSON.stringify(after[f]);
    if (a !== b) {
      entries.push({ fieldPath: String(f), before: before[f], after: after[f] });
    }
  }
  return entries;
}

/**
 * What a compiled rule arrives at.
 *
 * Read off the rule rather than off the form, so a hand-built calculation answers it too —
 * which is the half of the product list that must not go blank when a product has no form.
 */
/** How many ways a product offers, or null when it has no form to count them from. */
function wayCountOf(template: ProductTemplate | null | undefined): number | null {
  return template === null || template === undefined ? null : waysOf(template).length;
}

/**
 * The facts this product's ways read, in way order.
 *
 * Off `waysOf` for the reason `wayCountOf` is: one accessor decides what a way IS, so the
 * count and the facts can never describe different sets. A `flatAmount` way states no fact,
 * so this can be SHORTER than the count — which is why the board only names a fact when the
 * two are both one, rather than pairing them off by index.
 *
 * Keys, never labels: the fact registry is already on the admin's side of the wire and
 * resolves them per locale, and a label sent from here would be a second, staler authority.
 */
function wayFactKeysOf(template: ProductTemplate | null | undefined): string[] {
  if (template === null || template === undefined) return [];
  return waysOf(template).flatMap((way) => ('fact' in way ? [way.fact] : []));
}

/**
 * What stops a product going live (v33.0.0). A cap-only product works out nothing by design,
 * so only its asks count; every other one needs a calculation too.
 */
function notReadyReasons(
  capOnly: boolean,
  incomeRule: unknown,
  askCount: number,
): SurrogateProductNotReadyReason[] {
  const reasons: SurrogateProductNotReadyReason[] = [];
  if (!capOnly && (incomeRule === null || incomeRule === undefined)) {
    reasons.push('no_calculation');
  }
  if (askCount === 0) reasons.push('asks_nothing');
  return reasons;
}

function outputKindOf(
  rule: { output?: { kind?: string } } | null,
): 'monthlyIncome' | 'maxAmount' | null {
  const kind = rule?.output?.kind;
  return kind === 'monthlyIncome' || kind === 'maxAmount' ? kind : null;
}

/**
 * A stored `loanLimits` blob's cap table, or `undefined` when the program states none.
 *
 * A blob and not a DTO, because this is the READ path: what came back from Postgres is JSON
 * that a DTO validated on the way in, possibly under an older shape. A table with no `rows`
 * array reads as ABSENT rather than as an empty one — the coverage warning skips a program
 * with no table on purpose (three of the four compound banks publish no cap), and a
 * half-written blob must land in that same silence rather than reporting every cell missing.
 */
function storedMaxLoanByFact(raw: unknown): MaxLoanByFactConfig | undefined {
  if (raw === null || typeof raw !== 'object') return undefined;
  const table = (raw as { maxLoanByFact?: unknown }).maxLoanByFact;
  if (table === null || typeof table !== 'object') return undefined;
  return Array.isArray((table as { rows?: unknown }).rows)
    ? (table as MaxLoanByFactConfig)
    : undefined;
}

/** v37.1.0 — what a car program finances; `any` when a car program states none, null off car. */
function carConditionFor(productCategory: string, value: CarCondition | undefined): CarCondition | null {
  if (productCategory !== 'car') return null;
  return value ?? 'any';
}

/**
 * The catalog caps as stored (v37.7.0): trimmed, a blank per-applicant entry dropped so "no cap
 * of its own" has one spelling. One body for the product's caps and a name's own.
 */
function dbrDefaultsFromDto(dto: SetSurrogateProductDbrDefaultsDto): DbrDefaults {
  const byType = Object.fromEntries(
    Object.entries(dto.dbr.dbrCapPercentByEmploymentType ?? {}).filter(
      ([, value]) => value.trim() !== '',
    ),
  );
  return {
    dbrCapPercent: dto.dbr.dbrCapPercent.trim(),
    ...(Object.keys(byType).length > 0 ? { dbrCapPercentByEmploymentType: byType } : {}),
  };
}

/** The debt-burden part of an eligibility blob, for an audit event's before / after. */
function dbrPartOf(eligibility: unknown): Record<string, unknown> {
  const e = (eligibility ?? {}) as Record<string, unknown>;
  return {
    dbrCapPercent: e['dbrCapPercent'] ?? null,
    dbrCapPercentByEmploymentType: e['dbrCapPercentByEmploymentType'] ?? null,
    dbrBands: e['dbrBands'] ?? null,
  };
}
