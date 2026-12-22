import type { IncomeBand } from '@features/bank-programs/bank-programs.types';
import type { EnumerationRow } from '@features/lookups/lookups.api.service';

/** The I-Score classes lookup on Manage values. */
export const I_SCORE_CLASS_TYPE = 'i_score_class';

/**
 * One row of an I-Score table as the bank-program form draws it: a class, the scores it
 * covers, and the percentage it counts.
 *
 * `band` is the row's edges as the ENGINE reads them, `[from, to)`: the lowest class opened to
 * 0 and the highest left with no top, as the server's shared table is
 * (`platformIScoreTiers`). `null` on the one "No I-Score" row — a blank score has no edges and
 * is stored as the table's `noScorePercent`, not as a band.
 */
export interface IScoreClassRow {
  /** Stable per row: the class key, or the band's lower edge when there is no class. */
  readonly key: string;
  /** The class's name, in the page's language. */
  readonly label: string;
  /** The scores it covers as Manage values states them (`300–399`), `null` for No I-Score. */
  readonly range: string | null;
  readonly band: IncomeBand | null;
  /** The percentage this class counts, as Manage values states it (`'85'`). */
  readonly percent: string;
}

/**
 * The SHARED I-Score table, as rows: the I-Score classes on Manage values, the "No I-Score"
 * class first and the rest in score order.
 *
 * Mirrors the server's `platformIScoreTiers` exactly, refusals included: an active class with
 * no percentage, half a range, two classes starting on one score or two classes with no range
 * leave the server with NO shared table (every score then counts 100%), and this returns `[]`
 * for the same lists so the screen never shows a policy the engine is not quoting.
 */
export function iScoreClassRows(rows: readonly EnumerationRow[], isAr: boolean): IScoreClassRow[] {
  const active = rows.filter((r) => r.active);
  if (active.length === 0) return [];
  let noScore: IScoreClassRow | null = null;
  const ranged: Array<{ row: EnumerationRow; from: number; to: number | null }> = [];
  for (const row of active) {
    const percent = row.incomePercent;
    if (percent === null || percent === undefined || percent.trim() === '') return [];
    const from = row.rangeFrom ?? null;
    const to = row.rangeTo ?? null;
    if (from === null && to === null) {
      if (noScore !== null) return [];
      noScore = {
        key: row.key,
        label: labelOf(row, isAr),
        range: null,
        band: null,
        percent: percentText(percent),
      };
      continue;
    }
    if (from === null) return [];
    ranged.push({ row, from, to });
  }
  ranged.sort((a, b) => a.from - b.from);
  for (let i = 1; i < ranged.length; i += 1) {
    if ((ranged[i]?.from ?? 0) <= (ranged[i - 1]?.from ?? 0)) return [];
  }
  const classes = ranged.map((cls, index): IScoreClassRow => {
    const next = ranged[index + 1];
    return {
      key: cls.row.key,
      label: labelOf(cls.row, isAr),
      range: cls.to === null ? `${cls.from}+` : `${cls.from}–${cls.to}`,
      band: {
        fromInclusive: index === 0 ? '0' : String(cls.from),
        toExclusive: next === undefined ? null : String(next.from),
        incomeEGP: percentText(cls.row.incomePercent),
      },
      percent: percentText(cls.row.incomePercent),
    };
  });
  if (classes.length === 0) return [];
  return noScore === null ? classes : [noScore, ...classes];
}

function labelOf(row: EnumerationRow, isAr: boolean): string {
  return (isAr ? row.labelAr : row.labelEn) || row.labelEn || row.key;
}

/** `'110.0000'` → `'110'`; absent → `'100'`. The table editor shows what it is given. */
export function percentText(raw: string | null | undefined): string {
  if (raw === null || raw === undefined || raw.trim() === '') return '100';
  const n = Number(raw);
  return Number.isFinite(n) ? String(n) : '100';
}
