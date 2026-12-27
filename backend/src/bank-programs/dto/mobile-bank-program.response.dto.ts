/**
 * Mobile-facing read-only DTO. Explicit ALLOWLIST per research.md R5.
 * Excludes: id, version, operator notes/tips, raw tier maps, derivation chains,
 *   wealth gates, qualitativeReviewMaxEGP, audit metadata.
 */
export class MobileBankProgramResponseDto {
  programCode!: string;
  friendlyName!: string;
  bankName!: string;
  productCategory!: string;
  /** Islamic-finance program — drives the Sharia chip on the catalog card. */
  isShariaCompliant!: boolean;
  displayRateRange!: { minPercent: string; maxPercent: string };
  displayMinEGP!: string;
  displayMaxEGP!: string;
  displayMinMonths!: number;
  displayMaxMonths!: number;
  requiredDocuments!: string[];
  /** v37.6.0 — documents the bank accepts but does not insist on. */
  optionalDocuments!: string[];
  adminFeeDisplay!: string;
  lifeInsuranceMandatory!: boolean;
  stampDutyDisplay!: string;
  acceptedEmploymentTypes!: string[];
  ageRangeDisplay!: string;
}
