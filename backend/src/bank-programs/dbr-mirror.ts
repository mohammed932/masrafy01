/**
 * A bank program's DEBT BURDEN as a mirror of the program catalog (v37.8.0).
 *
 * The catalog states the caps once — on the surrogate product when the name sells one, on the
 * program name otherwise — and every bank program marked `dbrSource = 'catalog'` holds a copy
 * of them in its own `eligibility`. A catalog save rewrites that copy on every such program;
 * "Override for this bank" (`'own'`) detaches the program, and nothing it then types reaches
 * the catalog.
 *
 * WRITTEN THROUGH, NOT INHERITED AT QUOTE TIME, unlike the duration or the rate. Thirty-odd
 * readers take the cap straight off `eligibility` (the engine, the calculator, the simulator,
 * the applications screens, the check scripts); a merge in the snapshot mapper would leave
 * every one of the others showing a figure the quote no longer uses. Keeping the stored blob
 * equal to what is quoted keeps all of them true with no reader changed.
 *
 * Pure: no database, no IO.
 */

import { Decimal } from '@prisma/client/runtime/library';
import type { DbrDefaults } from '@/platform-enumerations/platform-enumerations.repository';

export const DBR_SOURCES = ['catalog', 'own'] as const;
export type DbrSource = (typeof DBR_SOURCES)[number];

/** The stored column as the wire reads it: anything but `'catalog'` — NULL included — is own. */
export function dbrSourceOf(raw: string | null | undefined): DbrSource {
  return raw === 'catalog' ? 'catalog' : 'own';
}

/** Catalog caps a program can follow: the flat cap is stated. */
export type CatalogDbr = DbrDefaults & { dbrCapPercent: string };

export function statesCatalogDbr(dbr: DbrDefaults | null | undefined): dbr is CatalogDbr {
  return dbr != null && typeof dbr.dbrCapPercent === 'string' && dbr.dbrCapPercent.trim() !== '';
}

/**
 * The program's eligibility with the catalog's caps in place of its own.
 *
 * A MIRROR, so everything that decides the debt-burden cap is the catalog's: the flat cap, the
 * caps per kind of applicant (absent when the catalog states none), and no income bands —
 * the catalog states none, and a band table left behind would still beat the flat cap for
 * every applicant without a cap of their own. The income rule's own cap
 * (`incomeAssumption.dbrCapPercentOverride`) lives on another blob and is untouched.
 *
 * Returns a NEW object; the input is not modified.
 */
export function withCatalogDbr<T extends object>(eligibility: T, dbr: CatalogDbr): T {
  const next: Record<string, unknown> = { ...(eligibility as Record<string, unknown>) };
  next['dbrCapPercent'] = dbr.dbrCapPercent;
  const byType = dbr.dbrCapPercentByEmploymentType ?? {};
  if (Object.keys(byType).length > 0) next['dbrCapPercentByEmploymentType'] = { ...byType };
  else delete next['dbrCapPercentByEmploymentType'];
  delete next['dbrBands'];
  return next as T;
}

/** Whether a program's stored caps already equal the catalog's — the mirror would write nothing. */
export function mirrorsCatalogDbr(eligibility: unknown, dbr: CatalogDbr): boolean {
  const e = (eligibility ?? {}) as Record<string, unknown>;
  // Compared as Decimals (Principle I): "50" and "50.0000" are the same cap.
  const same = (a: unknown, b: unknown) => {
    if (typeof a !== 'string' || typeof b !== 'string') return a === undefined && b === undefined;
    try {
      return new Decimal(a).equals(new Decimal(b));
    } catch {
      return false;
    }
  };
  if (!same(e['dbrCapPercent'], dbr.dbrCapPercent)) return false;
  if (Array.isArray(e['dbrBands']) && e['dbrBands'].length > 0) return false;
  const own = (e['dbrCapPercentByEmploymentType'] ?? {}) as Record<string, unknown>;
  const cat = dbr.dbrCapPercentByEmploymentType ?? {};
  const keys = new Set([...Object.keys(own), ...Object.keys(cat)]);
  for (const key of keys) if (!same(own[key], cat[key])) return false;
  return true;
}
