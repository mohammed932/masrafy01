import type {
  FactGridAxis,
  FactGridBand,
  FactGridCell,
  FactGridConfig,
} from '@shared/ui/fact-grid.rules';

/**
 * The car pricing card (v37.0.0) — what an operator types, and the five grids the engine reads.
 *
 * The card is rows by down payment (a band: a lower edge and an optional upper one) with a rate
 * and up to four more figures, plus exceptions: which cars (every car, a category or a brand) and
 * which fuel (any, petrol / diesel or electric) — so "German + Electric" or "Mercedes + Electric"
 * is one line (v37.2.0) — on all bands or some, setting any figure. Underneath, every figure is ONE
 * grid on the same four axes (`CAR_PRICING_AXES` — mirrors the backend's): the deposit, the brand,
 * the fuel, the brand's category. The grid tries the cell naming the most axes first, an earlier
 * axis outranking every later one, so per figure the most exact line wins: brand + fuel, brand,
 * category + fuel, fuel, category, then the band's row. Nothing here names a bank, a brand or a
 * category — they arrive as list values.
 *
 * v37.2.0 — a line may name a car MODEL (Toyota Corolla). Its tables then carry a fifth axis, the
 * model, second after the deposit (`CAR_PRICING_AXES_WITH_MODEL`), so a model outranks its brand:
 * model + fuel, model, brand + fuel, brand, category + fuel, fuel, category, the row. A card with
 * no model line is written on the four axes exactly as before; both shapes read back.
 */

export type CarFigure = 'rate' | 'maxYears' | 'insurance' | 'interestFreeYears' | 'oldestCar';

export const CAR_FIGURES: readonly CarFigure[] = [
  'rate',
  'maxYears',
  'insurance',
  'interestFreeYears',
  'oldestCar',
];

export interface CarBand {
  from: string;
  to: string | null;
}

/** Which cars a line is about: every car, one category, one brand, or one model. */
export type CarExceptionKind = 'all' | 'category' | 'brand' | 'model';

/** What the car runs on: `null` on a line means any fuel. */
export type CarFuel = 'gas' | 'electric';

export interface CarException {
  kind: CarExceptionKind;
  /** The category, brand or model list value; `null` for every car. */
  value: string | null;
  /** The fuel the line is limited to; `null` = any fuel. Every car needs one (else it is the row). */
  fuel: CarFuel | null;
  bands: 'all' | number[];
  figures: Partial<Record<CarFigure, string>>;
}

export interface CarPricing {
  bands: CarBand[];
  rows: Array<Partial<Record<CarFigure, string>>>;
  exceptions: CarException[];
}

/** The five slots the card owns — every other plan slot is left as the form found it. */
export interface CarPricingGrids {
  rateByFact?: FactGridConfig;
  maxMonthsByFact?: FactGridConfig;
  carInsuranceRateByFact?: FactGridConfig;
  interestFreeYearsByFact?: FactGridConfig;
  maxVehicleAgeYearsByFact?: FactGridConfig;
}

export const CAR_PRICING_SLOTS = [
  'rateByFact',
  'maxMonthsByFact',
  'carInsuranceRateByFact',
  'interestFreeYearsByFact',
  'maxVehicleAgeYearsByFact',
] as const satisfies ReadonlyArray<keyof CarPricingGrids>;

const SLOT_OF: Record<CarFigure, keyof CarPricingGrids> = {
  rate: 'rateByFact',
  maxYears: 'maxMonthsByFact',
  insurance: 'carInsuranceRateByFact',
  interestFreeYears: 'interestFreeYearsByFact',
  oldestCar: 'maxVehicleAgeYearsByFact',
};

/** Mirrors the backend's `CAR_PRICING_AXES` (`plan-inherit.ts`). */
export const CAR_PRICING_AXES: readonly FactGridAxis[] = [
  { factKey: 'car_down_payment_percent' },
  { factKey: 'what_brand_is_the_car' },
  { factKey: 'car_fuel_type' },
  { factKey: 'what_brand_is_the_car', via: 'parentClass' },
];

/** Mirrors the backend's `CAR_PRICING_AXES_WITH_MODEL`: the same, with the model second. */
export const CAR_PRICING_AXES_WITH_MODEL: readonly FactGridAxis[] = [
  { factKey: 'car_down_payment_percent' },
  { factKey: 'what_model_is_the_car' },
  { factKey: 'what_brand_is_the_car' },
  { factKey: 'car_fuel_type' },
  { factKey: 'what_brand_is_the_car', via: 'parentClass' },
];

/** The fuel answers a line keys on. Petrol / diesel and electric rank the same (one fuel axis);
 *  a car is one or the other, so they never clash. Every car is asked the fuel (v37.2.0); the
 *  band rows still price every car no line covers. */
export const ELECTRIC_FUEL = 'electric';
export const GAS_FUEL = 'petrol_diesel';

const FUEL_KEY: Record<CarFuel, string> = { gas: GAS_FUEL, electric: ELECTRIC_FUEL };

/** A line about a category, a brand or a model names a list value; one about every car does not. */
export function needsValue(kind: CarExceptionKind): kind is 'category' | 'brand' | 'model' {
  return kind !== 'all';
}

/** One cell's keys on the five axes — deposit, model, brand, fuel, category. */
type Keys5 = [
  FactGridCell['keys'][number],
  FactGridCell['keys'][number],
  FactGridCell['keys'][number],
  FactGridCell['keys'][number],
  FactGridCell['keys'][number],
];

const NUMBER = /^\d+(\.\d+)?$/;

export function emptyCarPricing(): CarPricing {
  return { bands: [{ from: '0', to: null }], rows: [{}], exceptions: [] };
}

/** True when any card slot holds a grid. */
export function hasCarPricingGrids(grids: CarPricingGrids | null | undefined): boolean {
  return CAR_PRICING_SLOTS.some((slot) => grids?.[slot] !== undefined);
}

// ── Card → grids ──────────────────────────────────────────────────────────────────────────────

function bandKey(band: CarBand): FactGridBand {
  return band.to === null || band.to === ''
    ? { fromInclusive: band.from }
    : { fromInclusive: band.from, toExclusive: band.to };
}

/** What the grid stores for a figure: years become months for the term, the rest as typed. */
function stored(figure: CarFigure, value: string): string {
  if (figure !== 'maxYears') return value;
  const months = Number(value) * 12;
  return String(Math.round(months));
}

/** A line's keys on the model, brand, fuel and category axes. */
function exceptionKeys(ex: CarException): [Keys5[1], Keys5[2], Keys5[3], Keys5[4]] {
  const fuel = ex.fuel === null ? null : { key: FUEL_KEY[ex.fuel] };
  if (ex.kind === 'model') return [{ key: ex.value ?? '' }, null, fuel, null];
  if (ex.kind === 'brand') return [null, { key: ex.value ?? '' }, fuel, null];
  if (ex.kind === 'category') return [null, null, fuel, { key: ex.value ?? '' }];
  return [null, null, fuel, null];
}

function bandIndexes(ex: CarException, bandCount: number): number[] {
  return ex.bands === 'all'
    ? Array.from({ length: bandCount }, (_, i) => i)
    : [...ex.bands].sort((a, b) => a - b);
}

/**
 * The five grids. A figure no row and no exception states writes no grid at all; an exception on
 * "all bands" is written once per band (the grid has no "every band" key that still ranks it).
 */
export function carPricingToGrids(p: CarPricing): CarPricingGrids {
  const out: CarPricingGrids = {};
  // The model axis only when a line names a model: every other card keeps its four axes.
  const withModel = p.exceptions.some((ex) => ex.kind === 'model');
  const axes = withModel ? CAR_PRICING_AXES_WITH_MODEL : CAR_PRICING_AXES;
  const keysOf = (k: Keys5): FactGridCell['keys'] => (withModel ? k : [k[0], k[2], k[3], k[4]]);
  for (const figure of CAR_FIGURES) {
    const cells: FactGridCell[] = [];
    p.bands.forEach((band, i) => {
      const value = p.rows[i]?.[figure];
      if (value !== undefined && value !== '') {
        cells.push({
          keys: keysOf([bandKey(band), null, null, null, null]),
          value: stored(figure, value),
        });
      }
    });
    for (const ex of p.exceptions) {
      const value = ex.figures[figure];
      if (value === undefined || value === '') continue;
      const [model, brand, fuel, category] = exceptionKeys(ex);
      for (const i of bandIndexes(ex, p.bands.length)) {
        const band = p.bands[i];
        if (band === undefined) continue;
        cells.push({
          keys: keysOf([bandKey(band), model, brand, fuel, category]),
          value: stored(figure, value),
        });
      }
    }
    if (cells.length === 0) continue;
    out[SLOT_OF[figure]] = {
      axes: axes.map((a) => ({ ...a })),
      cells,
      onNoMatch: figure === 'rate' ? 'reject' : 'useFallback',
    };
  }
  return out;
}

// ── Grids → card ──────────────────────────────────────────────────────────────────────────────

function sameAxes(axes: readonly FactGridAxis[], want: readonly FactGridAxis[]): boolean {
  if (axes.length !== want.length) return false;
  return axes.every((a, i) => {
    const w = want[i];
    const via = a.via === 'parentClass' ? 'parentClass' : undefined;
    return w !== undefined && a.factKey === w.factKey && via === w.via;
  });
}

/** A cell's keys on the five axes, from a grid on either shape; `null` when it is neither. */
function keys5(axes: readonly FactGridAxis[], keys: FactGridCell['keys']): Keys5 | null {
  if (sameAxes(axes, CAR_PRICING_AXES_WITH_MODEL)) {
    return [keys[0] ?? null, keys[1] ?? null, keys[2] ?? null, keys[3] ?? null, keys[4] ?? null];
  }
  if (sameAxes(axes, CAR_PRICING_AXES)) {
    return [keys[0] ?? null, null, keys[1] ?? null, keys[2] ?? null, keys[3] ?? null];
  }
  return null;
}

function shown(figure: CarFigure, value: string): string {
  if (figure !== 'maxYears') return value;
  const years = Number(value) / 12;
  return Number.isFinite(years) ? String(Number(years.toFixed(4))) : value;
}

type Cls = { kind: 'row' } | { kind: CarExceptionKind; value: string | null; fuel: CarFuel | null };

/** What a cell is on the card, or `null` when the card cannot type it (two of model, brand and
 *  category in one cell, a fuel answer it does not know, a key that is not a key). */
function classify(keys: Keys5): Cls | null {
  const [, model, brand, fuelKey, category] = keys;
  const isKey = (k: unknown): k is { key: string } =>
    k !== null && typeof k === 'object' && typeof (k as { key?: unknown }).key === 'string';
  const stated = (k: unknown): boolean => k !== null && k !== undefined;
  if (!stated(model) && !stated(brand) && !stated(fuelKey) && !stated(category)) {
    return { kind: 'row' };
  }
  if ([model, brand, category].filter(stated).length > 1) return null;
  let fuel: CarFuel | null = null;
  if (stated(fuelKey)) {
    if (!isKey(fuelKey)) return null;
    if (fuelKey.key === ELECTRIC_FUEL) fuel = 'electric';
    else if (fuelKey.key === GAS_FUEL) fuel = 'gas';
    else return null;
  }
  if (stated(model)) return isKey(model) ? { kind: 'model', value: model.key, fuel } : null;
  if (stated(brand)) return isKey(brand) ? { kind: 'brand', value: brand.key, fuel } : null;
  if (stated(category)) {
    return isKey(category) ? { kind: 'category', value: category.key, fuel } : null;
  }
  return { kind: 'all', value: null, fuel };
}

/**
 * The card a set of grids reads as, or `null` when they are not in the card's shape (another
 * axis set, an edge the card cannot type, two exceptions in one cell) — the form then leaves
 * them untouched and says so.
 */
export function carPricingFromGrids(grids: CarPricingGrids | null | undefined): CarPricing | null {
  if (!grids || !hasCarPricingGrids(grids)) return null;
  const figures = CAR_FIGURES.filter((f) => grids[SLOT_OF[f]] !== undefined);

  // The bands: every deposit edge any cell states, in order.
  const bandIds = new Map<string, CarBand>();
  for (const figure of figures) {
    const grid = grids[SLOT_OF[figure]]!;
    if (keys5(grid.axes, []) === null) return null;
    for (const cell of grid.cells) {
      const b = cell.keys[0];
      if (b === null || b === undefined || typeof b !== 'object' || 'key' in b) return null;
      if (
        b.fromExclusive !== undefined ||
        b.toInclusive !== undefined ||
        b.fromInclusive === undefined
      )
        return null;
      const band: CarBand = { from: b.fromInclusive, to: b.toExclusive ?? null };
      bandIds.set(`${band.from}|${band.to ?? ''}`, band);
    }
  }
  const bands = [...bandIds.values()].sort((a, b) => Number(a.from) - Number(b.from));
  const indexOf = new Map(bands.map((b, i) => [`${b.from}|${b.to ?? ''}`, i]));
  const rows: CarPricing['rows'] = bands.map(() => ({}));

  // Per exception (kind + value, in order of first sight): band → figures.
  const groups: Array<{
    kind: CarExceptionKind;
    value: string | null;
    fuel: CarFuel | null;
    byBand: Map<number, Partial<Record<CarFigure, string>>>;
  }> = [];
  for (const figure of figures) {
    const grid = grids[SLOT_OF[figure]]!;
    for (const cell of grid.cells) {
      const b = cell.keys[0] as FactGridBand;
      const i = indexOf.get(`${b.fromInclusive}|${b.toExclusive ?? ''}`)!;
      const k = keys5(grid.axes, cell.keys);
      const cls = k === null ? null : classify(k);
      if (cls === null) return null;
      const value = shown(figure, cell.value);
      if (cls.kind === 'row') {
        rows[i]![figure] = value;
        continue;
      }
      let g = groups.find(
        (x) => x.kind === cls.kind && x.value === cls.value && x.fuel === cls.fuel,
      );
      if (!g) {
        g = { kind: cls.kind, value: cls.value, fuel: cls.fuel, byBand: new Map() };
        groups.push(g);
      }
      g.byBand.set(i, { ...(g.byBand.get(i) ?? {}), [figure]: value });
    }
  }

  // Bands with the same figures become one exception line.
  const exceptions: CarException[] = [];
  for (const g of groups) {
    const sets = new Map<
      string,
      { figures: Partial<Record<CarFigure, string>>; bands: number[] }
    >();
    for (const [i, f] of [...g.byBand.entries()].sort((a, b) => a[0] - b[0])) {
      const id = CAR_FIGURES.map((k) => f[k] ?? '').join('|');
      const s = sets.get(id) ?? { figures: f, bands: [] };
      s.bands.push(i);
      sets.set(id, s);
    }
    for (const s of sets.values()) {
      exceptions.push({
        kind: g.kind,
        value: g.value,
        fuel: g.fuel,
        bands: s.bands.length === bands.length ? 'all' : s.bands,
        figures: s.figures,
      });
    }
  }
  return { bands, rows, exceptions };
}

// ── Problems ──────────────────────────────────────────────────────────────────────────────────

export interface CarPricingIssue {
  where: 'band' | 'exception';
  index: number;
  message: string;
  /** Not wrong, only not finished yet (no car picked, no figure typed): the card holds it back
   *  on the line being edited and shows it once the editor closes. Still blocks Save. */
  unfinished?: true;
}

function badNumber(figure: CarFigure, value: string | undefined): boolean {
  if (value === undefined || value === '') return false;
  if (!NUMBER.test(value)) return true;
  // A 0% RATE is a price (v37.2.0: "80% down → 0%"), read as 0% by the engine's rate table. Any
  // other figure at 0 is read as "not stated" and falls through to the next cell, so a 0 typed
  // there would be ignored — refused instead.
  if (Number(value) === 0) return figure !== 'rate';
  if (Number(value) < 0) return true;
  if (figure === 'maxYears') return !Number.isInteger(Number(value) * 12);
  return false;
}

/** Every problem, where it is — the card shows each under its own line. */
export function carPricingIssues(p: CarPricing): CarPricingIssue[] {
  const issues: CarPricingIssue[] = [];
  p.bands.forEach((band, i) => {
    const add = (message: string): void => void issues.push({ where: 'band', index: i, message });
    const last = i === p.bands.length - 1;
    if (!NUMBER.test(band.from) || Number(band.from) > 100) {
      add($localize`:@@carPricing.err.from:Type the down payment this band starts at (0–100%).`);
      return;
    }
    if (band.to !== null && band.to !== '') {
      if (!NUMBER.test(band.to) || Number(band.to) > 100 || Number(band.to) <= Number(band.from)) {
        add(
          $localize`:@@carPricing.err.to:The band must end above where it starts, at 100% at most.`,
        );
        return;
      }
    } else if (!last) {
      add(
        $localize`:@@carPricing.err.open:Only the last band can be open-ended — type where this one ends.`,
      );
      return;
    }
    const next = p.bands[i + 1];
    if (
      next &&
      band.to !== null &&
      band.to !== '' &&
      NUMBER.test(next.from) &&
      Number(next.from) < Number(band.to)
    ) {
      add($localize`:@@carPricing.err.overlap:This band overlaps the next one.`);
      return;
    }
    const row = p.rows[i] ?? {};
    if (row.rate === undefined || row.rate === '') {
      add($localize`:@@carPricing.err.rate:Type a rate for this band.`);
      return;
    }
    if (CAR_FIGURES.some((f) => badNumber(f, row[f]))) {
      add(
        $localize`:@@carPricing.err.number:A figure here is not a number (a term in years must come to whole months).`,
      );
    }
  });
  p.exceptions.forEach((ex, i) => {
    const add = (message: string, unfinished = false): void =>
      void issues.push({
        where: 'exception',
        index: i,
        message,
        ...(unfinished ? { unfinished: true as const } : {}),
      });
    if (needsValue(ex.kind) && (ex.value === null || ex.value === '')) {
      add(
        ex.kind === 'model'
          ? $localize`:@@carPricing.err.model:Pick the model.`
          : ex.kind === 'brand'
            ? $localize`:@@carPricing.err.brand:Pick the brand.`
            : $localize`:@@carPricing.err.category:Pick the category.`,
        true,
      );
      return;
    }
    if (ex.kind === 'all' && ex.fuel === null) {
      add(
        $localize`:@@carPricing.err.allAnyFuel:Pick a fuel — every car with any fuel is the band's own row.`,
      );
      return;
    }
    if (ex.bands !== 'all' && ex.bands.length === 0) {
      add($localize`:@@carPricing.err.bands:Pick at least one band.`, true);
      return;
    }
    if (!CAR_FIGURES.some((f) => (ex.figures[f] ?? '') !== '')) {
      add($localize`:@@carPricing.err.figure:Type at least one figure.`, true);
      return;
    }
    if (CAR_FIGURES.some((f) => badNumber(f, ex.figures[f]))) {
      add(
        $localize`:@@carPricing.err.number:A figure here is not a number (a term in years must come to whole months).`,
      );
      return;
    }
    // I2 — two lines setting the same figure for the same car on the same band: the engine
    // takes the first, the card would read back the last.
    const bandsOf = (e: CarException): number[] =>
      e.bands === 'all' ? p.bands.map((_, b) => b) : e.bands;
    const clash = p.exceptions
      .slice(0, i)
      .some(
        (o) =>
          o.kind === ex.kind &&
          (o.value ?? '') === (ex.value ?? '') &&
          o.fuel === ex.fuel &&
          bandsOf(o).some((b) => bandsOf(ex).includes(b)) &&
          CAR_FIGURES.some((f) => (o.figures[f] ?? '') !== '' && (ex.figures[f] ?? '') !== ''),
      );
    if (clash) {
      add(
        $localize`:@@carPricing.err.duplicate:Another line already sets this figure for the same car on the same band.`,
      );
    }
  });
  return issues;
}

/** The first problem, for a host's save gate; `null` when the card can be saved. */
export function carPricingProblem(p: CarPricing): string | null {
  return carPricingIssues(p)[0]?.message ?? null;
}

// ── What one car gets (v37.7.0) ───────────────────────────────────────────────────────────────
//
// The card read the way a quote reads its grids, so "Try a car" and a rule's "If empty: …" say
// what an offer would. Each figure is its own grid in the engine (`resolveFactGrid`): the cells
// that fit the car are tried most exact first — a bitmask over the axes a cell names, deposit
// first, then model, brand, fuel, category — so per figure: model + fuel, model, brand + fuel,
// brand, category + fuel, fuel, category, then the band's row. A line that leaves the figure
// empty writes no cell, so the next one down answers. A 0 counts only as a RATE.

/** A car as the card's lines read it; `null` is "not known" (only a line that names nothing
 *  there can fit it). */
export interface CarProbe {
  category: string | null;
  brand: string | null;
  model: string | null;
  fuel: CarFuel | null;
}

/** Where a figure came from: a band's own row, or a rule (its index in `exceptions`). */
export type CarFigureSource = { from: 'row'; band: number } | { from: 'rule'; index: number };

export interface CarFigureHit {
  value: string;
  source: CarFigureSource;
}

/** The engine's `specificity` over the card's axes after the deposit (model 8, brand 4, fuel 2,
 *  category 1) — the same bitmask, so the card and a quote agree on which line wins. */
function lineRank(ex: CarException): number {
  return (
    (ex.kind === 'model' ? 8 : 0) +
    (ex.kind === 'brand' ? 4 : 0) +
    (ex.fuel !== null ? 2 : 0) +
    (ex.kind === 'category' ? 1 : 0)
  );
}

function lineFits(ex: CarException, car: CarProbe): boolean {
  if (ex.fuel !== null && ex.fuel !== car.fuel) return false;
  if (ex.kind === 'all') return true;
  if (ex.value === null || ex.value === '') return false;
  if (ex.kind === 'model') return ex.value === car.model;
  if (ex.kind === 'brand') return ex.value === car.brand;
  return ex.value === car.category;
}

/** A figure a quote reads: a number, above 0 — except a rate, where 0% is a price. */
function counts(figure: CarFigure, raw: string | undefined): raw is string {
  if (raw === undefined || !NUMBER.test(raw)) return false;
  return figure === 'rate' || Number(raw) > 0;
}

/**
 * The figure one car gets on one band, and where it comes from; `null` when nothing states it
 * (no rate at all is no offer). `skip` leaves one line out — what the car gets if that line
 * left the figure empty.
 */
export function carFigureFor(
  p: CarPricing,
  figure: CarFigure,
  band: number,
  car: CarProbe,
  skip = -1,
): CarFigureHit | null {
  let best: { rank: number; index: number; value: string } | null = null;
  for (let index = 0; index < p.exceptions.length; index += 1) {
    const ex = p.exceptions[index];
    if (ex === undefined || index === skip) continue;
    const value = ex.figures[figure];
    if (!counts(figure, value) || !lineFits(ex, car)) continue;
    if (ex.bands !== 'all' && !ex.bands.includes(band)) continue;
    const rank = lineRank(ex);
    // Rank 0 names nothing but the deposit, as the row does: the row's cell is stored first.
    if (rank > 0 && (best === null || rank > best.rank)) best = { rank, index, value };
  }
  if (best !== null) return { value: best.value, source: { from: 'rule', index: best.index } };
  const own = p.rows[band]?.[figure];
  if (counts(figure, own)) return { value: own, source: { from: 'row', band } };
  for (let index = 0; index < p.exceptions.length; index += 1) {
    const ex = p.exceptions[index];
    if (ex === undefined || index === skip || lineRank(ex) !== 0) continue;
    const value = ex.figures[figure];
    if (!counts(figure, value) || !lineFits(ex, car)) continue;
    if (ex.bands !== 'all' && !ex.bands.includes(band)) continue;
    return { value, source: { from: 'rule', index } };
  }
  return null;
}

/** The band a down payment falls in — from its start, up to (not at) its end, the last one
 *  open — or `null` when no band holds it. */
export function carBandOf(p: CarPricing, percent: number): number | null {
  for (let i = 0; i < p.bands.length; i += 1) {
    const band = p.bands[i];
    if (band === undefined || !NUMBER.test(band.from) || percent < Number(band.from)) continue;
    const open = band.to === null || band.to === '';
    if (!open && (!NUMBER.test(band.to!) || percent >= Number(band.to))) continue;
    return i;
  }
  return null;
}

/** A down-payment range no band holds: `from` null is "under", `to` null is "and above". */
export interface CarBandGap {
  from: string | null;
  to: string | null;
}

/**
 * Where the card makes no offer: under the first band, between two bands, above a last band that
 * ends. The rate table refuses there (`onNoMatch: 'reject'`), so the customer gets nothing from
 * this bank. Only once every edge reads as a number — a half-typed band says nothing yet.
 */
export function carBandGaps(p: CarPricing): CarBandGap[] {
  const edgeOk = (v: string | null): boolean => v === null || v === '' || NUMBER.test(v);
  if (p.bands.length === 0 || p.bands.some((b) => !NUMBER.test(b.from) || !edgeOk(b.to))) {
    return [];
  }
  const sorted = [...p.bands].sort((a, b) => Number(a.from) - Number(b.from));
  const out: CarBandGap[] = [];
  let reached = '0';
  for (const band of sorted) {
    if (Number(band.from) > Number(reached)) {
      out.push({ from: Number(reached) === 0 ? null : reached, to: band.from });
    }
    if (band.to === null || band.to === '') return out;
    if (Number(band.to) > Number(reached)) reached = band.to;
  }
  if (Number(reached) < 100) out.push({ from: reached, to: null });
  return out;
}

/** Each parent the car lists file a value under: a model's brand, a brand's category. */
export interface CarParents {
  brandOfModel: ReadonlyMap<string, string | null>;
  categoryOfBrand: ReadonlyMap<string, string | null>;
}

/** The cars a rule is about, parents filled in — one per fuel when the rule says "any fuel",
 *  since another line may treat the two fuels differently. */
export function carRuleProbes(ex: CarException, parents: CarParents): CarProbe[] {
  const value = ex.value === null || ex.value === '' ? null : ex.value;
  const model = ex.kind === 'model' ? value : null;
  const brand =
    ex.kind === 'brand' ? value : model === null ? null : (parents.brandOfModel.get(model) ?? null);
  const category =
    ex.kind === 'category'
      ? value
      : brand === null
        ? null
        : (parents.categoryOfBrand.get(brand) ?? null);
  const fuels: CarFuel[] = ex.fuel !== null ? [ex.fuel] : ['gas', 'electric'];
  return fuels.map((fuel) => ({ category, brand, model, fuel }));
}

/** What a rule's cars get for one figure with the rule left out: one answer per band it covers
 *  and per car it is about (`null` where nothing states the figure). */
export function carRuleWithout(
  p: CarPricing,
  index: number,
  figure: CarFigure,
  probes: readonly CarProbe[],
): Array<CarFigureHit | null> {
  const ex = p.exceptions[index];
  if (ex === undefined) return [];
  const out: Array<CarFigureHit | null> = [];
  for (const band of bandIndexes(ex, p.bands.length)) {
    for (const car of probes) out.push(carFigureFor(p, figure, band, car, index));
  }
  return out;
}
