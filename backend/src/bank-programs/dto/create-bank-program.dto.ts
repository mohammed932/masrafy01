import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { TenorConfigDto } from './sub-configs/tenor-config.dto';
import { LoanLimitsConfigDto } from './sub-configs/loan-limits-config.dto';
import { PricingConfigDto } from './sub-configs/pricing-config.dto';
import { EligibilityConfigDto } from './sub-configs/eligibility-config.dto';
import { PerformanceCriteriaConfigDto } from './sub-configs/performance-criteria-config.dto';
import { IncomeAssumptionConfigDto } from './sub-configs/income-assumption-config.dto';
import { FeesConfigDto } from './sub-configs/fees-config.dto';
import { PLANS_SOURCES, type PlansSource } from '../../matching/pipeline/plan-inherit';
import { DBR_SOURCES, type DbrSource } from '../dbr-mirror';
import { ProgramCaseDto } from './program-case.dto';

const PROGRAM_TYPES = ['income_proof', 'income_surrogate'] as const;
export type ProgramType = (typeof PROGRAM_TYPES)[number];

/** v37.1.0 — what a car program finances. */
export const CAR_CONDITIONS = ['new', 'used', 'any'] as const;
export type CarCondition = (typeof CAR_CONDITIONS)[number];

export class CreateBankProgramDto {
  /**
   * Optional — auto-generated server-side from bank + category when omitted
   * (A33: codes are never hand-typed). A supplied value still validates.
   */
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9_-]{3,32}$/, { message: 'programCode must match ^[A-Z0-9_-]{3,32}$' })
  programCode?: string;

  @IsString() @MinLength(1) @MaxLength(80) bankName!: string;
  @IsOptional() @IsString() @MaxLength(30) bankId?: string;
  @IsString() @MinLength(1) @MaxLength(120) friendlyName!: string;
  @IsOptional() @IsString() @MaxLength(120) friendlyNameAr?: string;

  /**
   * Predefined program-name catalog key (`program_name` enumeration). Every
   * program is an instance of a curated archetype — `friendlyName` is that
   * archetype's label, not free text. Membership is checked at the service
   * layer (`PROGRAM_NAME_KEY_UNKNOWN`).
   */
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  @Matches(/^[a-z0-9_]+$/, { message: 'programNameKey must match ^[a-z0-9_]+$' })
  programNameKey!: string;

  @IsIn(PROGRAM_TYPES) programType!: ProgramType;

  /** Resolves to `product_category` enumeration; validated at service layer. */
  @IsString() productCategory!: string;

  /** Feature 008: Sharia / Islamic banking flag. Pricing semantics + UI labels shift. */
  @IsOptional() @IsBoolean() isShariaCompliant?: boolean;

  /**
   * Whose PLAN tables this program reads: its own, or the surrogate product's.
   *
   * ABSENT READS AS `'own'` — every program written before this field existed carries its
   * own figures, so the absent case must be the one that changes nothing. `@IsOptional()` is
   * right here rather than `@ValidateIf`: there is no "clear" spelling to preserve, because
   * the save is a full replacement and absent already IS `'own'`.
   */
  @IsOptional() @IsIn(PLANS_SOURCES) plansSource?: PlansSource;
  /**
   * v37.7.0 — whose DEBT-BURDEN caps this program holds. `'catalog'`: the server writes the
   * program catalog's caps into `eligibility` (whatever the request carried there) and keeps
   * them in step with every later catalog save. `'own'` / absent: the bank's figures as sent.
   * `'catalog'` under a name whose catalog states no caps is stored as own.
   */
  @IsOptional() @IsIn(DBR_SOURCES) dbrSource?: DbrSource;
  /** v37.1.0 — car programs only: the kind of car financed. Absent on a car program = `any`. */
  @IsOptional() @IsIn(CAR_CONDITIONS) carCondition?: CarCondition;

  /**
   * v36.4.0 — the bank's CASES: combinations of answers that replace a figure or refuse,
   * first match wins. Absent or `[]` = none (a full-replacement save clears them).
   */
  @ApiPropertyOptional({ type: [ProgramCaseDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => ProgramCaseDto)
  cases?: ProgramCaseDto[];

  @IsOptional() @IsString() @MaxLength(4000) operatorNotes?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  operatorTips?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  requiredDocuments?: string[];

  /**
   * v37.6.0 — `required_document` keys the bank accepts but does not insist on: the app
   * marks them "Optional" and sends the application without them. A key also in
   * `requiredDocuments` is dropped from here on save (required wins).
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  optionalDocuments?: string[];

  @ValidateNested() @Type(() => TenorConfigDto) tenor!: TenorConfigDto;
  @ValidateNested() @Type(() => LoanLimitsConfigDto) loanLimits!: LoanLimitsConfigDto;
  @ValidateNested() @Type(() => PricingConfigDto) pricing!: PricingConfigDto;
  @ValidateNested() @Type(() => EligibilityConfigDto) eligibility!: EligibilityConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => PerformanceCriteriaConfigDto)
  performanceCriteria?: PerformanceCriteriaConfigDto;

  @ValidateNested()
  @Type(() => IncomeAssumptionConfigDto)
  incomeAssumption!: IncomeAssumptionConfigDto;
  @ValidateNested() @Type(() => FeesConfigDto) fees!: FeesConfigDto;

  /**
   * Feature 011 / FR-032 — sparse map of config dot-path → `'team_estimated'`.
   *
   * Only the NON-default state is sent: an ABSENT path means the bank stated the
   * number. That is what keeps every pre-existing program live on deploy (FR-037) —
   * `{}` marks nothing estimated, so nothing goes dark.
   *
   * Shape only here. The paths are checked against the program's own numeric fields
   * in the service (`VALUE_SOURCE_PATH_UNKNOWN`), because this DTO cannot see the
   * configuration it is describing.
   */
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'string', enum: ['team_estimated'] },
    example: { 'incomeAssumption.keyTable.general.incomeEGP': 'team_estimated' },
    description:
      'FR-032 — sparse config dot-path → team_estimated. An ABSENT path is bank-stated.',
  })
  @IsOptional()
  @IsObject()
  valueSources?: Record<string, 'team_estimated'>;
}
