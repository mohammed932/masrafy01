/**
 * The Car Buyers (no-payslip) car programmes' pricing cards (v37.2.0), written as an operator
 * reads them and converted by the admin card's OWN code (`carPricingToGrids`), so every seeded
 * programme opens on the card exactly as written here. Writes
 * `src/bank-programs/demo-figures/car-buyers-cards.ts`; re-run after editing a card below.
 *
 *   npx tsx scripts/gen-car-buyers-cards.ts
 *
 * Each of the four banks sells two programmes under `car_buyers_program`: one for NEW cars and
 * one for USED cars (`bank_program.carCondition`). Every figure is this team's illustration —
 * the seed marks each one estimated.
 *
 * v37.2.1 — also the PRODUCT's card (`CAR_BUYERS_PRODUCT_CARD`), the "Bank defaults" a new bank
 * program selling `down_payment_income` starts from (`productCard` below).
 */
import { writeFileSync } from 'node:fs';
import {
  carPricingFromGrids,
  carPricingIssues,
  carPricingToGrids,
  type CarException,
  type CarPricing,
} from '../../admin/src/app/shared/ui/car-pricing/car-pricing.rules';

// The card's problem messages are `$localize` strings; outside Angular, read them as written.
(globalThis as unknown as { $localize: (s: TemplateStringsArray, ...v: unknown[]) => string }).$localize = (
  strings,
  ...values
) => strings.reduce((out, s, i) => out + s + (i < values.length ? String(values[i]) : ''), '').replace(/^:[^:]*:/, '');

interface BankRates {
  /** New cars: 20–30%, 30–50%, 50–80%, 80% and above. */
  newRates: [string, string, string, string];
  /** Used cars: 30–50%, 50–80%, 80% and above. */
  usedRates: [string, string, string];
  /** Mercedes-Benz, new, on the two lower bands. */
  mercedesNew: string;
  /** A BMW electric car, new, at 30–50%. */
  bmwElectric: string;
  /** Mercedes-Benz, used, at 30–50%. */
  mercedesUsed: string;
  /** A new Toyota Corolla at 30–50% (a model's own rate, v37.2.0). */
  corollaNew: string;
}

const BANKS: Record<string, BankRates> = {
  CRE: { newRates: ['14', '12', '8', '0'], usedRates: ['16', '13', '0'], mercedesNew: '11', bmwElectric: '8', mercedesUsed: '14', corollaNew: '10.5' },
  NXT: { newRates: ['15', '12.5', '9', '0'], usedRates: ['17', '14', '0'], mercedesNew: '12', bmwElectric: '9', mercedesUsed: '15', corollaNew: '11' },
  BANQUE: { newRates: ['13.5', '11', '7', '0'], usedRates: ['15.5', '12', '0'], mercedesNew: '10.5', bmwElectric: '7.5', mercedesUsed: '13.5', corollaNew: '9.5' },
  // The operator's example: 30% → 10%, 50% → 6%, 80% → 0%.
  NBE: { newRates: ['13', '10', '6', '0'], usedRates: ['15', '11', '0'], mercedesNew: '9', bmwElectric: '7', mercedesUsed: '13', corollaNew: '8.5' },
};

const line = (
  kind: CarException['kind'],
  value: string | null,
  fuel: CarException['fuel'],
  bands: CarException['bands'],
  figures: CarException['figures'],
): CarException => ({ kind, value, fuel, bands, figures });

/**
 * A NEW car: four down-payment bands, the top one at 0%; one interest-free year on 50–80%;
 * Chinese cars a shorter term, electric cars a longer one and cheaper cover, a Chinese electric
 * car in between; European cars dearer cover; Mercedes-Benz a lower rate on the two lower bands;
 * a BMW electric car its own rate at 30–50%; a Toyota Corolla its own rate at 30–50% and an
 * electric BYD Seal a longer term (a model's own line, v37.2.0).
 */
function newCard(r: BankRates): CarPricing {
  return {
    bands: [
      { from: '20', to: '30' },
      { from: '30', to: '50' },
      { from: '50', to: '80' },
      { from: '80', to: null },
    ],
    rows: [
      { rate: r.newRates[0], maxYears: '5', insurance: '3.5' },
      { rate: r.newRates[1], maxYears: '6', insurance: '3' },
      { rate: r.newRates[2], maxYears: '7', insurance: '2.5', interestFreeYears: '1' },
      { rate: r.newRates[3], maxYears: '3', insurance: '2' },
    ],
    exceptions: [
      line('category', 'chinese', null, [1, 2], { maxYears: '5' }),
      line('all', null, 'electric', [0, 1, 2], { maxYears: '7', insurance: '2' }),
      line('category', 'chinese', 'electric', [1, 2], { maxYears: '6' }),
      line('category', 'european', null, 'all', { insurance: '4' }),
      line('brand', 'mercedes_benz', null, [0, 1], { rate: r.mercedesNew }),
      line('brand', 'bmw', 'electric', [1], { rate: r.bmwElectric }),
      // v37.2.0 — one model: a Corolla's own rate; an electric BYD Seal's own longest term.
      line('model', 'toyota_corolla', null, [1], { rate: r.corollaNew }),
      line('model', 'byd_seal', 'electric', [1, 2], { maxYears: '7' }),
    ],
  };
}

/**
 * A USED car: three bands from 30% down, the top one at 0%; the oldest car financed is 8 years
 * for any car no line covers, Chinese 5, Japanese and Korean 7, European 10, Mercedes-Benz 12,
 * electric 5 and a Chinese electric car 3, a Hyundai Elantra 9 and a Toyota Corolla 10; Chinese
 * cars a shorter term; European cars dearer cover; Mercedes-Benz its own rate at 30–50%.
 */
function usedCard(r: BankRates): CarPricing {
  return {
    bands: [
      { from: '30', to: '50' },
      { from: '50', to: '80' },
      { from: '80', to: null },
    ],
    rows: [
      { rate: r.usedRates[0], maxYears: '4', insurance: '4', oldestCar: '8' },
      { rate: r.usedRates[1], maxYears: '5', insurance: '3.5', oldestCar: '8' },
      { rate: r.usedRates[2], maxYears: '2', insurance: '3', oldestCar: '8' },
    ],
    exceptions: [
      line('category', 'chinese', null, 'all', { oldestCar: '5' }),
      line('category', 'chinese', null, [0, 1], { maxYears: '3' }),
      line('category', 'japanese', null, 'all', { oldestCar: '7' }),
      line('category', 'korean', null, 'all', { oldestCar: '7' }),
      line('category', 'european', null, 'all', { oldestCar: '10', insurance: '4.5' }),
      line('brand', 'mercedes_benz', null, 'all', { oldestCar: '12' }),
      line('brand', 'mercedes_benz', null, [0], { rate: r.mercedesUsed }),
      line('all', null, 'electric', 'all', { oldestCar: '5' }),
      line('category', 'chinese', 'electric', 'all', { oldestCar: '3' }),
      // v37.2.0 — one model above its category: an Elantra to 9 years (Korean 7), a Corolla to
      // 10 (Japanese 7).
      line('model', 'hyundai_elantra', null, 'all', { oldestCar: '9' }),
      line('model', 'toyota_corolla', null, 'all', { oldestCar: '10' }),
    ],
  };
}

/**
 * The PRODUCT's card (v37.2.1) — "Bank defaults" on `down_payment_income`: what most banks
 * selling it price by, so a new bank program starts from a copy and changes only what its bank
 * does differently (the four banks above keep their own cards; each one is an override).
 *
 * ONE card for new and used cars alike: the new-car rates, plus the used-car OLDEST CAR limits —
 * an oldest-car limit reads the model year, which only a used car is asked (`quote.ts`: no model
 * year, no limit), so it never touches a new car. The operator's example rates (30% → 10%,
 * 50% → 6%, 80% → 0%), the rows and the general lines every bank above shares, the operator's
 * brand example — Mercedes-Benz at 10% over at most 4 years (48 months) on the two lower bands —
 * and the used cards' age limits (the operator's: Chinese 5, Japanese 7, European 10; with
 * Korean 7, Mercedes-Benz 12, electric 5, Chinese electric 3, any other car 8). A used-car
 * program still changes its bands when it is made (it lends from 30% down). The bank-specific
 * lines (BMW electric, a Corolla, a BYD Seal, a model's own age) stay on the banks' own cards.
 */
function productCard(): CarPricing {
  const card = newCard(BANKS['NBE']!);
  return {
    bands: card.bands,
    // Any car no line covers: at most 8 years old (used).
    rows: card.rows.map((row) => ({ ...row, oldestCar: '8' })),
    exceptions: [
      line('category', 'chinese', null, [1, 2], { maxYears: '5' }),
      line('category', 'chinese', null, 'all', { oldestCar: '5' }),
      line('all', null, 'electric', [0, 1, 2], { maxYears: '7', insurance: '2' }),
      line('all', null, 'electric', 'all', { oldestCar: '5' }),
      line('category', 'chinese', 'electric', [1, 2], { maxYears: '6' }),
      line('category', 'chinese', 'electric', 'all', { oldestCar: '3' }),
      line('category', 'japanese', null, 'all', { oldestCar: '7' }),
      line('category', 'korean', null, 'all', { oldestCar: '7' }),
      line('category', 'european', null, 'all', { insurance: '4', oldestCar: '10' }),
      line('brand', 'mercedes_benz', null, [0, 1], { rate: '10', maxYears: '4' }),
      line('brand', 'mercedes_benz', null, 'all', { oldestCar: '12' }),
    ],
  };
}

function toGrids(label: string, card: CarPricing): ReturnType<typeof carPricingToGrids> {
  const issues = carPricingIssues(card);
  if (issues.length > 0) throw new Error(`${label}: ${JSON.stringify(issues)}`);
  const grids = carPricingToGrids(card);
  if (carPricingFromGrids(grids) === null) throw new Error(`${label}: the card cannot read its own grids`);
  return grids;
}

const out: Record<string, ReturnType<typeof carPricingToGrids>> = {};
for (const [bank, rates] of Object.entries(BANKS)) {
  for (const [kind, card] of [
    ['NEW', newCard(rates)],
    ['USED', usedCard(rates)],
  ] as const) {
    out[`${bank}_${kind}`] = toGrids(`${bank} ${kind}`, card);
  }
}
const product = toGrids('PRODUCT', productCard());

writeFileSync(
  'src/bank-programs/demo-figures/car-buyers-cards.ts',
  `/**
 * GENERATED by \`scripts/gen-car-buyers-cards.ts\` (v37.2.0) — edit the cards there and re-run.
 *
 * The Car Buyers (no-payslip) car programmes' pricing cards: a NEW and a USED card per bank, on
 * the car pricing card's axes (deposit, brand, fuel, the brand's category), converted by the admin
 * card's own code so each reads back on the card exactly.
 */
import type { CarCardGrids } from './car-card-grids';

export const CAR_BUYERS_CARDS: Readonly<Record<string, CarCardGrids>> = ${JSON.stringify(out, null, 2)};

/**
 * The PRODUCT's card (v37.2.1): \`down_payment_income\`'s "Bank defaults", copied into each new
 * bank program selling it (\`sheet-figures.ts\`).
 */
export const CAR_BUYERS_PRODUCT_CARD: CarCardGrids = ${JSON.stringify(product, null, 2)};
`,
);
console.log(`wrote ${Object.keys(out).length} cards + the product's: ${Object.keys(out).join(', ')}`);
