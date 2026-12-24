/**
 * The unit a mortgage applicant is buying or borrowing against, derived from what they answered.
 *
 * Pure module: no Nest, no Prisma (Constitution Principle V). The mortgage sibling of
 * `car-details.ts`, and ONE function for the reason that one is: apply, preview and the admin
 * simulator all call it, so the same applicant's unit is the same unit on every path (A33 —
 * "preview and apply deriving the same engine input differently").
 *
 * ─── Answers win, the body is the fallback ────────────────────────────────────
 *
 * The unit's value comes from the `mortgage_unit_value` answer (v37.10.0). Until then the app
 * sent `mortgageDetails` in the request body built from a retired bucket question, and every
 * build since v31.0.0 has sent a value of 0 — so the body is kept only as the fallback for those
 * builds, and a zero there still caps nothing (`ltv-ceiling.ts` ignores a price ≤ 0).
 *
 * ─── What the down payment means here ─────────────────────────────────────────
 *
 * The client's calculator asks for the unit's value and the amount wanted, never a down payment:
 * whether the applicant is buying ("I need a unit") or borrowing against one they own ("I have a
 * unit"), the part of the value they are NOT borrowing is `value − amount`. That figure is what
 * `computeDownPaymentPercent` (`cascade-adapter.ts`) turns into the share a rate table may band
 * on, exactly as a car's price less its deposit. Floored at zero: an ask above the value is not
 * a negative deposit, it is an ask the financed share will cap.
 *
 * ─── Absent is absent ─────────────────────────────────────────────────────────
 *
 * `undefined` when the value was not answered and no body was sent. Never a zero value: a zero
 * would make every financed-share cap zero (FR-044).
 */
import { Decimal } from '@prisma/client/runtime/library';

import type { MortgageDetails, SurrogateFactValue } from '../types';

/** The unit's value the applicant states, as the registry knows it (a platform fact). */
export const MORTGAGE_UNIT_VALUE_FACT_KEY = 'mortgage_unit_value';

/**
 * The property type and stage the cascade reads when no body says otherwise. They describe the
 * questionnaire's own default customer (a ready residential unit) and price nothing on any live
 * program; they exist only because `MortgageDetails` carries them.
 */
const DEFAULT_PROPERTY_TYPE = 'apartment';
const DEFAULT_CONSTRUCTION_STAGE = 'ready';

function numericFact(
  byKey: Readonly<Record<string, SurrogateFactValue>> | undefined,
  key: string,
): Decimal | undefined {
  const value = byKey?.[key];
  if (value === undefined || value.kind !== 'numeric') return undefined;
  return value.value.isFinite() ? value.value : undefined;
}

/**
 * The unit figures for the engine: from the answer when it is there, from the request body
 * otherwise.
 *
 * `requestedAmountEGP` is the amount the applicant asked for — the same figure the quote starts
 * from — so the part of the value they keep is measured against what they actually asked.
 */
export function mortgageDetailsFrom(
  byKey: Readonly<Record<string, SurrogateFactValue>> | undefined,
  requestedAmountEGP: Decimal | undefined,
  body?: MortgageDetails | undefined,
): MortgageDetails | undefined {
  const propertyValueEGP = numericFact(byKey, MORTGAGE_UNIT_VALUE_FACT_KEY);
  if (propertyValueEGP === undefined || propertyValueEGP.lessThanOrEqualTo(0)) return body;
  const asked =
    requestedAmountEGP !== undefined && requestedAmountEGP.isFinite()
      ? requestedAmountEGP
      : new Decimal(0);
  return {
    propertyValueEGP,
    downPaymentEGP: Decimal.max(new Decimal(0), propertyValueEGP.minus(asked)),
    propertyType: body?.propertyType ?? DEFAULT_PROPERTY_TYPE,
    isCompound: body?.isCompound ?? false,
    constructionStage: body?.constructionStage ?? DEFAULT_CONSTRUCTION_STAGE,
  };
}
