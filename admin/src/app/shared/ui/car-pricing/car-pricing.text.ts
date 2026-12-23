import {
  CAR_FIGURES,
  type CarBand,
  type CarBandGap,
  type CarException,
  type CarExceptionKind,
  type CarFigure,
  type CarFigureHit,
  type CarFigureSource,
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

/** The unit after exactly one: "1 year", not "1 years". */
const CAR_FIGURE_UNIT_ONE: Partial<Record<CarFigure, string>> = {
  maxYears: $localize`:@@carPricing.unit.year:year`,
  interestFreeYears: $localize`:@@carPricing.unit.year:year`,
  oldestCar: $localize`:@@carPricing.unit.yearOld:year old`,
};

/** A figure with its unit: "10%", "2% a year", "4 years", "1 year". */
export function carFigureValue(f: CarFigure, value: string): string {
  const v = trim(value);
  const unit = (v === '1' ? CAR_FIGURE_UNIT_ONE[f] : undefined) ?? CAR_FIGURE_UNIT[f];
  return unit.startsWith('%') ? `${v}${unit}` : `${v} ${unit}`;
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

/** "Down payment under 20% → no offer", "30–40%", "80% and above" — where no band holds it. */
export function carGapText(gap: CarBandGap): string {
  if (gap.from === null) {
    return $localize`:@@carPricing.gap.under:Down payment under ${trim(gap.to ?? '')}:TO:% → no offer`;
  }
  if (gap.to === null) {
    return $localize`:@@carPricing.gap.above:Down payment ${trim(gap.from)}:FROM:% and above → no offer`;
  }
  return $localize`:@@carPricing.gap.between:Down payment ${trim(gap.from)}:FROM:–${trim(gap.to)}:TO:% → no offer`;
}

/**
 * What a rule's empty figure gives its cars (v37.7.0), said in the open rule: the grey number in
 * its box (only when it is one number) and the line under the box. The rule's row no longer says
 * it — a row shows only what its rule changes.
 */
export interface CarInheritView {
  placeholder: string;
  hint: string;
}

export const CAR_INHERIT_TABLE = $localize`:@@carPricing.inherit.table:the table`;

/**
 * What a car gets where nothing on the card states a figure, in that figure's own terms — never
 * a bare "none": no interest-free years is 0 of them (`null`: counted as the number 0), no rate
 * is no offer (the quote refuses), no oldest car is any age, and a term or an insurance the card
 * leaves alone is "not set".
 */
function carEmptyWord(f: CarFigure): string | null {
  switch (f) {
    case 'interestFreeYears':
      return null;
    case 'rate':
      return $localize`:@@carPricing.empty.rate:no offer`;
    case 'oldestCar':
      return $localize`:@@carPricing.empty.anyAge:any age`;
    default:
      return $localize`:@@carPricing.empty.notSet:not set`;
  }
}

export function carInheritView(
  figure: CarFigure,
  hits: ReadonlyArray<CarFigureHit | null>,
  sourceName: (source: CarFigureSource) => string,
): CarInheritView {
  if (hits.length === 0) return { placeholder: '', hint: '' };
  const numbers = new Set<string>();
  const words = new Set<string>();
  const sources: string[] = [];
  let stated = 0;
  for (const hit of hits) {
    if (hit === null) {
      const word = carEmptyWord(figure);
      if (word === null) numbers.add('0');
      else words.add(word);
      continue;
    }
    stated += 1;
    numbers.add(trim(hit.value));
    const name = sourceName(hit.source);
    if (!sources.includes(name)) sources.push(name);
  }
  if (stated === 0) {
    return {
      placeholder: '',
      hint: $localize`:@@carPricing.inherit.none:If empty: none`,
    };
  }
  // Smallest first, so several read as a spread ("3 / 5 / 6 / 7 years") whichever rule or table
  // row each came from; the unit once, and a word ("no offer") after the numbers.
  const sorted = [...numbers].sort((a, b) => Number(a) - Number(b));
  const list = (sep: string): string =>
    [carFigureValue(figure, sorted.join(sep)), ...words].join(sep);
  return {
    placeholder: sorted.length === 1 && words.size === 0 ? (sorted[0] ?? '') : '',
    hint: $localize`:@@carPricing.inherit.from:If empty: ${list(' · ')}:VALUES: (from ${sources.join(', ')}:SOURCES:)`,
  };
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
