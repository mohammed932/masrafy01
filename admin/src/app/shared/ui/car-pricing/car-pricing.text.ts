import {
  CAR_FIGURES,
  type CarBand,
  type CarException,
  type CarExceptionKind,
  type CarFigure,
  type CarFuel,
} from './car-pricing.rules';

/**
 * The words the car pricing card is read in (v37.0.0) — one copy for the card and for every
 * page that shows a program's pricing back, so "Brand BMW · all bands → Rate 9%" reads the
 * same on the form and on the detail page.
 */

export const CAR_FIGURE_LABEL: Record<CarFigure, string> = {
  rate: $localize`:@@carPricing.fig.rate:Rate`,
  maxYears: $localize`:@@carPricing.fig.maxYears:Longest term`,
  insurance: $localize`:@@carPricing.fig.insurance:Insurance`,
  interestFreeYears: $localize`:@@carPricing.fig.interestFree:Interest-free`,
  oldestCar: $localize`:@@carPricing.fig.oldestCar:Oldest car`,
};

export const CAR_FIGURE_UNIT: Record<CarFigure, string> = {
  rate: '%',
  maxYears: $localize`:@@carPricing.unit.years:years`,
  insurance: $localize`:@@carPricing.unit.perYear:% a year`,
  interestFreeYears: $localize`:@@carPricing.unit.years:years`,
  oldestCar: $localize`:@@carPricing.unit.yearsOld:years old`,
};

export const CAR_KIND_LABEL: Record<CarExceptionKind, string> = {
  all: $localize`:@@carPricing.kind.all:Every car`,
  category: $localize`:@@carPricing.kind.category:Category`,
  brand: $localize`:@@carPricing.kind.brand:Brand`,
  model: $localize`:@@carPricing.kind.model:Model`,
};

export const CAR_FUEL_LABEL: Record<CarFuel, string> = {
  gas: $localize`:@@carPricing.fuel.gas:Petrol / diesel`,
  electric: $localize`:@@carPricing.kind.electric:Electric`,
};

/** "25" → "25", "2.5000" → "2.5". */
function trim(v: string): string {
  return /^\d+\.\d+$/.test(v) ? v.replace(/0+$/, '').replace(/\.$/, '') : v;
}

export function carBandText(band: CarBand): string {
  return band.to === null || band.to === ''
    ? $localize`:@@carPricing.bandOpen:${trim(band.from)}:FROM:% and above`
    : `${trim(band.from)}–${trim(band.to)}%`;
}

/** A figure with its unit: "10%", "2% a year", "4 years". */
export function carFigureValue(f: CarFigure, value: string): string {
  const unit = CAR_FIGURE_UNIT[f];
  return unit.startsWith('%') ? `${trim(value)}${unit}` : `${trim(value)} ${unit}`;
}

export function carFigureText(f: CarFigure, value: string): string {
  return `${CAR_FIGURE_LABEL[f]} ${carFigureValue(f, value)}`;
}

/**
 * Which down payments a line covers, as its row shows them under the "Down payment" heading:
 * "Any", "20–80%", "20–30%, 80% and above". Bands that touch (one ends where the next starts)
 * read as one range — "20–30%, 30–50%, 50–80%" is "20–80%".
 */
export function carDownText(ex: CarException, bands: readonly CarBand[]): string {
  if (ex.bands === 'all') return $localize`:@@carPricing.anyDown:Any`;
  const runs: Array<{ last: number; band: CarBand }> = [];
  for (const i of [...ex.bands].sort((a, b) => a - b)) {
    const band = bands[i];
    if (band === undefined) continue;
    const run = runs[runs.length - 1];
    if (run && run.last === i - 1 && touches(run.band.to, band.from)) {
      run.band = { from: run.band.from, to: band.to };
      run.last = i;
    } else {
      runs.push({ last: i, band });
    }
  }
  return runs.map((r) => carBandText(r.band)).join(', ');
}

/** One band ends where the next starts ("30" and "30.00" do). */
function touches(to: string | null, from: string): boolean {
  if (to === null || to.trim() === '' || from.trim() === '') return false;
  const a = Number(to);
  const b = Number(from);
  return Number.isFinite(a) && Number.isFinite(b) && a === b;
}

/**
 * "Brand BMW · all bands → Rate 9% · Longest term 5 years", "Category German · Electric · 50% and
 * above → Rate 0%", "Electric · all bands → Longest term 7 years".
 */
export function carExceptionSentence(
  ex: CarException,
  bands: readonly CarBand[],
  nameOf: (ex: CarException) => string,
): string {
  const parts: string[] = [];
  if (ex.kind !== 'all') parts.push(`${CAR_KIND_LABEL[ex.kind]} ${nameOf(ex)}`);
  if (ex.fuel !== null) parts.push(CAR_FUEL_LABEL[ex.fuel]);
  if (parts.length === 0) parts.push(CAR_KIND_LABEL.all);
  const who = parts.join(' · ');
  return `${who} · ${carLineText({ ...ex, fuel: null }, bands)}`;
}

/**
 * A line as it reads under its car in the tree, the car itself left out: "Electric · 30–50% →
 * Rate 8%", "all bands → Oldest car 12 years old".
 */
export function carLineText(ex: CarException, bands: readonly CarBand[]): string {
  const on =
    ex.bands === 'all'
      ? $localize`:@@carPricing.allBandsShort:all bands`
      : ex.bands
          .map((b) => bands[b])
          .filter((b): b is CarBand => b !== undefined)
          .map(carBandText)
          .join(', ');
  const what = CAR_FIGURES.filter((f) => (ex.figures[f] ?? '') !== '')
    .map((f) => carFigureText(f, ex.figures[f]!))
    .join(' · ');
  const fuel = ex.fuel === null ? '' : `${CAR_FUEL_LABEL[ex.fuel]} · `;
  return `${fuel}${on} → ${what || '…'}`;
}

/** A car-list value as the card picks it: its key, its label, and what it is filed under. */
export interface CarListOption {
  value: string;
  label: string;
  parent: string | null;
}

/** The three car lists the card picks from, in the page's language. A model is labelled with its
 *  brand ("Toyota Corolla"), so a picker of every model still reads. */
export function carListOptions(
  members: {
    categories: readonly {
      key: string;
      labelEn: string;
      labelAr: string;
      parentKey: string | null;
    }[];
    brands: readonly { key: string; labelEn: string; labelAr: string; parentKey: string | null }[];
    models: readonly { key: string; labelEn: string; labelAr: string; parentKey: string | null }[];
  },
  isAr: boolean,
): { categories: CarListOption[]; brands: CarListOption[]; models: CarListOption[] } {
  const label = (m: { labelEn: string; labelAr: string }): string => (isAr ? m.labelAr : m.labelEn);
  const brandName = new Map(members.brands.map((b) => [b.key, label(b)]));
  const opt = (m: { key: string; labelEn: string; labelAr: string; parentKey: string | null }) => ({
    value: m.key,
    label: label(m),
    parent: m.parentKey,
  });
  return {
    categories: members.categories.map(opt),
    brands: members.brands.map(opt),
    models: members.models.map((m) => ({
      ...opt(m),
      label: `${brandName.get(m.parentKey ?? '') ?? ''} ${label(m)}`.trim(),
    })),
  };
}
