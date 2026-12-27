/**
 * check:engine — does the matching engine return the RIGHT figures, on every program?
 *
 * Two parts, both through the running API (the admin simulator endpoint, which runs the same
 * quote and order as the customer preview):
 *
 *   A. TESTING fixtures. A "TESTING Bank" with four "TESTING" programs under a "TESTING Loans"
 *      name, each with simple numbers chosen so every expected figure can be worked out by hand.
 *      Cases state their expected result up front (rate, term, instalment, binding constraint,
 *      refusal reason, order) and are compared against what the engine returns. The fixtures are
 *      created through the same endpoints the dashboard uses (so their validation runs too),
 *      created for the run and DELETED at the end, so nothing of them stays in the dashboard.
 *
 *   B. Every live program. Each loan type × each program name offered under it, answered
 *      exactly as that name's own questions ask (served questions, gates honoured), and every
 *      offer's money re-derived independently: instalment from the annuity (or flat) formula,
 *      cash + fees = loan, fee lines sum, total payable, cost of credit, the debt-ratio cap, the
 *      term and amount within the program's own limits.
 *
 * Usage (backend running on :3000):  npx tsx scripts/check-engine.ts [--keep]
 *   --keep   leave the TESTING fixtures in place after the run.
 * Exit code 1 when any check fails.
 */

import {
  TESTING_CUSTOMER_EMAIL,
  TESTING_CUSTOMER_INCOMPLETE_EMAIL,
  TESTING_CUSTOMER_PASSWORD,
  ensureTestingCustomers,
  removeTestingCustomers,
} from './engine-check/testing-customer';

const API = process.env.ENGINE_CHECK_API ?? 'http://localhost:3000/api/admin';
const EMAIL = process.env.ENGINE_CHECK_EMAIL ?? 'ops@masrafy.local';
const PASSWORD = process.env.ENGINE_CHECK_PASSWORD ?? 'ChangeMe_OnFirstLogin_!2026';
const KEEP = process.argv.includes('--keep');

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

let token = '';
async function signIn(): Promise<void> {
  const res = await fetch(API + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const login = (await res.json()) as Json;
  token = login['data']?.['accessToken'] ?? '';
  if (!token) throw new Error('login failed: ' + JSON.stringify(login));
}
async function call(method: string, path: string, body?: unknown, retried = false): Promise<Json> {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  // The admin token lives 15 minutes; a long run signs in again once.
  if (res.status === 401 && !retried && path !== '/auth/login') {
    await signIn();
    return call(method, path, body, true);
  }
  if (res.status === 204) return { success: true };
  return (await res.json()) as Json;
}
async function ok(method: string, path: string, body?: unknown): Promise<Json> {
  const r = await call(method, path, body);
  if (r['success'] !== true) throw new Error(`${method} ${path} → ${JSON.stringify(r)}`);
  return r['data'];
}

// ── Independent money formulas (NOT the engine's code) ──────────────────────────────────────
const annuity = (P: number, ratePct: number, n: number): number => {
  const r = ratePct / 100 / 12;
  return r === 0 ? P / n : (P * r) / (1 - Math.pow(1 + r, -n));
};
const flatInstalment = (P: number, ratePct: number, n: number): number =>
  (P * (1 + (ratePct / 100) * (n / 12))) / n;
const pvAnnuity = (A: number, ratePct: number, n: number): number => {
  const r = ratePct / 100 / 12;
  return r === 0 ? A * n : (A * (1 - Math.pow(1 + r, -n))) / r;
};
const pvFlat = (A: number, ratePct: number, n: number): number => (A * n) / (1 + (ratePct / 100) * (n / 12));
const instalmentFor = (P: number, ratePct: number, n: number, basis: string): number =>
  basis === 'flat' ? flatInstalment(P, ratePct, n) : annuity(P, ratePct, n);

// ── Answers ──────────────────────────────────────────────────────────────────────────────────
type Answer = { questionCode: string; optionCode?: string; optionCodes?: string[]; numericValue?: string; textValue?: string };
const A = (code: string, v: string | number | string[]): Answer =>
  Array.isArray(v)
    ? { questionCode: code, optionCodes: v }
    : typeof v === 'number'
      ? { questionCode: code, numericValue: String(v) }
      : { questionCode: code, optionCode: v };

const BASE_PROFILE: Record<string, string | number | string[]> = {
  monthly_income: 10000,
  repayment_period_months: 60,
  amount_requested: 100000,
  months_in_current_job: 36,
  can_transfer_salary: 'yes',
  residence_governorate: 'cairo',
  additional_income: 'no',
  has_bank_statement: 'yes',
  current_loans: ['none'],
  i_score_band: 'above_625',
};
const answers = (over: Record<string, string | number | string[] | undefined> = {}): Answer[] =>
  Object.entries({ ...BASE_PROFILE, ...over })
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => A(k, v as string | number | string[]));

async function simulate(body: Json): Promise<Json> {
  return call('POST', '/matching/simulate', body);
}

/**
 * A program in a run's result. Shown programs carry an offer; since v36.0.0 the customer sees
 * only what they match, and the simulator lists the rest under `hidden` with the reason —
 * returned here in the same shape (`figures: null`, `figuresUnavailableReason`).
 */
function lookup(r: Json, code: string): Json | undefined {
  const shown = (r['data']?.['matches'] as Json[] | undefined)?.find((m) => m['programCode'] === code);
  if (shown) return shown;
  const h = (r['data']?.['hidden'] as Json[] | undefined)?.find((m) => m['programCode'] === code);
  return h ? { ...h, figures: null, figuresUnavailableReason: h['reason'] } : undefined;
}

// ── Reporting ────────────────────────────────────────────────────────────────────────────────
let passed = 0;
const failures: string[] = [];
function expect(label: string, cond: boolean, detail: string): void {
  if (cond) passed++;
  else failures.push(`${label} — ${detail}`);
}
const near = (a: number, b: number, tol = 0.05): boolean => Math.abs(a - b) <= tol;

// ═════════════════════════════════════════════════════════════════════════════════════════════
// PART A — TESTING fixtures with exact expectations
// ═════════════════════════════════════════════════════════════════════════════════════════════
const NAME_KEY = 'testing_loans';
/** One TESTING bank per fixture: a bank sells one program per name and loan type. */
const bankNameOf = (i: number): string => `TESTING Bank ${i + 1}`;
/** The fixture whose bank is a partner bank — what "fastest answer" puts first. */
const FEATURED_FIXTURE = 'TESTING-ISCORE';

interface Fixture {
  code: string;
  friendly: string;
  rate: number;
  basis: 'reducing' | 'flat';
  minMonths: number;
  maxMonths: number;
  minAmount: number;
  maxAmount: number;
  dbrCap: number;
  dbrBands?: { capPercent: string; upToIncomeEGP: string | null }[];
  iScoreTiers?: { bands: { fromInclusive: string; toExclusive: string | null; incomeEGP: string }[] };
  adminFeePct: number;
  docs: string[];
  /** Part D: another loan type, another name, a no-payslip rule, a financed-share cap. */
  category?: 'personal' | 'car' | 'mortgage' | 'business';
  nameKey?: string;
  programType?: 'income_proof' | 'income_surrogate';
  incomeAssumption?: Json;
  ltvPercent?: number;
  /** Mortgage (v37.14.0): the limit on THIS loan's instalment, % of income. */
  installmentCap?: number;
  /** Part F: tables merged into the program's own blocks (plans by deposit, car-age rules). */
  extra?: { pricing?: Json; loanLimits?: Json; tenor?: Json };
  /** Part I (v37.1.0): what a car program finances. */
  carCondition?: 'new' | 'used' | 'any';
}
const DOCS = ['NATIONAL_ID_FRONT', 'NATIONAL_ID_BACK', 'salary_certificate', 'hr_letter', 'bank_statement'];
const FIXTURES: Fixture[] = [
  // The plain case: one DBR cap, one rate, a 1% admin fee.
  { code: 'TESTING-SIMPLE', friendly: 'TESTING Simple', rate: 24, basis: 'reducing', minMonths: 12, maxMonths: 60, minAmount: 10000, maxAmount: 1000000, dbrCap: 50, adminFeePct: 1, docs: DOCS },
  // DBR by income band: ≤5,000 → 30% · ≤15,000 → 40% · above → 50%.
  { code: 'TESTING-BANDS', friendly: 'TESTING Bands', rate: 20, basis: 'reducing', minMonths: 12, maxMonths: 60, minAmount: 10000, maxAmount: 1000000, dbrCap: 50,
    dbrBands: [ { capPercent: '30', upToIncomeEGP: '5000' }, { capPercent: '40', upToIncomeEGP: '15000' }, { capPercent: '50', upToIncomeEGP: null } ],
    adminFeePct: 1, docs: DOCS.slice(0, 3) },
  // I-Score: below 521 → 60% of income counted · 521–625 → 80% · above → 100%.
  { code: 'TESTING-ISCORE', friendly: 'TESTING I-Score', rate: 22, basis: 'reducing', minMonths: 12, maxMonths: 60, minAmount: 10000, maxAmount: 1000000, dbrCap: 50,
    iScoreTiers: { bands: [ { fromInclusive: '0', toExclusive: '521', incomeEGP: '60' }, { fromInclusive: '521', toExclusive: '626', incomeEGP: '80' }, { fromInclusive: '626', toExclusive: null, incomeEGP: '100' } ] },
    adminFeePct: 1, docs: DOCS.slice(0, 2) },
  // A flat rate and a 48-month ceiling.
  { code: 'TESTING-FLAT', friendly: 'TESTING Flat', rate: 12, basis: 'flat', minMonths: 12, maxMonths: 48, minAmount: 10000, maxAmount: 1000000, dbrCap: 50, adminFeePct: 1, docs: DOCS.slice(0, 1) },
];

async function ensureFixtures(): Promise<void> {
  // Banks
  const banks = (await ok('GET', '/banks')) as Json[];
  const bankOf: Json[] = [];
  for (const [i, f] of FIXTURES.entries()) {
    let bank = banks.find((b) => b['nameEnglish'] === bankNameOf(i));
    if (!bank) {
      bank = await ok('POST', '/banks', {
        nameEnglish: bankNameOf(i),
        nameArabic: `بنك TESTING ${i + 1}`,
        isActive: true,
        isFeatured: f.code === FEATURED_FIXTURE,
        notes: 'TESTING fixture for check:engine — not a real bank.',
      });
    } else if (!bank['isActive']) {
      bank = await ok('PATCH', `/banks/${bank['id']}/toggle`, { isActive: true, version: bank['version'] });
    }
    bankOf.push(bank);
  }

  // Program name
  const names = (await ok('GET', '/enumerations?type=program_name')) as Json[];
  let name = names.find((n) => n['key'] === NAME_KEY);
  if (!name) {
    name = await ok('POST', '/enumerations', { type: 'program_name', key: NAME_KEY, labelEn: 'TESTING Loans', labelAr: 'قروض TESTING', incomeBases: ['payslip'], categories: ['personal'] });
  } else if (!name['active']) {
    await ok('PATCH', `/enumerations/${name['id']}`, { active: true });
  }

  // Programs — copy a live payslip program's full shape, then put the simple numbers in.
  for (const [i, f] of FIXTURES.entries()) {
    await upsertFixture(f, bankNameOf(i), bankOf[i]!['id']);
  }
}

let templateCache: Json | null = null;
/** Create or update one TESTING program from its fixture, and switch it on. */
async function upsertFixture(f: Fixture, bankName: string, bankId: string): Promise<void> {
  const template = (templateCache ??= await ok('GET', '/bank-programs/ABK-PER-PRIVATE_SECTOR'));
  const existing = await call('GET', `/bank-programs/${f.code}`);
  const body = {
    bankName,
    bankId,
    friendlyName: f.friendly,
    friendlyNameAr: f.friendly,
    programNameKey: f.nameKey ?? NAME_KEY,
    programType: f.programType ?? 'income_proof',
    productCategory: f.category ?? 'personal',
    isShariaCompliant: false,
    operatorNotes: 'TESTING fixture for check:engine.',
    requiredDocuments: f.docs,
    tenor: { minMonths: f.minMonths, maxMonths: f.maxMonths },
    loanLimits: {
      minAmountEGP: String(f.minAmount),
      maxAmountEGP: String(f.maxAmount),
      ...(f.ltvPercent !== undefined ? { ltvCeilingPercent: String(f.ltvPercent) } : {}),
    },
    pricing: { isVariableRate: false, baseRatePercent: String(f.rate), rateBasis: f.basis },
    eligibility: (() => {
      // The template's own band table goes; a fixture states one or none.
      const { dbrBands: _drop, ...rest } = template['eligibility'] as Json;
      void _drop;
      return {
        ...rest,
        ageMin: 21,
        ageMax: 60,
        // The rules a customer must meet to be SHOWN the program (v36.0.0).
        minMonthlyIncomeEGP: '3000',
        minMonthsInJob: 6,
        acceptedTransferTypes: ['payroll', 'salary_transfer_letter'],
        dbrCapPercent: String(f.dbrCap),
        ...(f.dbrBands ? { dbrBands: f.dbrBands } : {}),
        ...(f.installmentCap !== undefined ? { installmentCapPercent: String(f.installmentCap) } : {}),
      };
    })(),
    incomeAssumption: f.incomeAssumption ?? { strategy: 'declared', ...(f.iScoreTiers ? { iScoreTiers: f.iScoreTiers } : {}) },
    ...(f.carCondition ? { carCondition: f.carCondition } : {}),
    fees: {
      ...template['fees'],
      adminFeePercent: String(f.adminFeePct),
      stampDutyPercent: '0',
      lifeInsurancePercent: '0',
      lifeInsuranceMandatory: false,
    },
  };
  if (f.extra) {
    Object.assign(body, {
      plansSource: 'own',
      pricing: { ...body.pricing, ...(f.extra.pricing ?? {}) },
      loanLimits: { ...body.loanLimits, ...(f.extra.loanLimits ?? {}) },
      tenor: { ...body.tenor, ...(f.extra.tenor ?? {}) },
    });
  }
  if (existing['success'] === true) {
    await ok('POST', `/bank-programs/${f.code}`, { ...body, version: existing['data']['version'] });
  } else {
    await ok('POST', '/bank-programs', { ...body, programCode: f.code });
  }
  const now = await ok('GET', `/bank-programs/${f.code}`);
  if (!now['active']) await ok('POST', `/bank-programs/${f.code}/toggle`, { active: true, version: now['version'] });
}

/**
 * Remove every TESTING row this run made — programs, then names, then banks — so nothing of it
 * is left in the dashboard (an inactive name still shows on the catalog, and a name on a product
 * shows on that product's card). The next run creates them again.
 */
async function removeFixtures(): Promise<void> {
  for (const fx of [...FIXTURES, ...EXTRA_FIXTURES, ...AUTO_FIXTURES, ...LE_FIXTURES, ...NU_FIXTURES]) {
    const now = await call('GET', `/bank-programs/${fx.code}`);
    if (now['success'] !== true) continue;
    const res = await fetch(`${API}/bank-programs/${fx.code}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}`, 'x-confirm-program-code': fx.code },
    });
    if (res.status >= 300) throw new Error(`delete ${fx.code} → ${res.status} ${await res.text()}`);
  }
  const names = (await ok('GET', '/enumerations?type=program_name')) as Json[];
  for (const n of names.filter((x) => [NAME_KEY, NOPAY_NAME_KEY, AUTO_NAME_KEY].includes(x['key']))) {
    await ok('DELETE', `/enumerations/${n['id']}`);
  }
  for (const b of (await ok('GET', '/banks')) as Json[]) {
    if (String(b['nameEnglish']).startsWith('TESTING Bank')) await ok('DELETE', `/banks/${b['id']}`);
  }
}

/** What a fixture should quote, worked out by hand from its numbers. */
function expectedQuote(
  f: Fixture,
  a: { income: number; debts: number; request: number; tenor: number; incomeFactorPct?: number; age?: number; carPrice?: number; monthsInJob?: number; transfer?: 'yes' | 'no' },
): { tenor: number; offered: number; cash: number; instalment: number; binding: string; dbrCap: number } | { refused: string; rule?: string } {
  // The rules a TESTING program states: age 21–60, income ≥ 3,000, 6+ months in the job, and
  // (payslip programs) a salary that can be transferred. Failing one HIDES the program.
  if (a.age !== undefined && (a.age < 21 || a.age > 60)) return { refused: 'NOT_ELIGIBLE', rule: 'age' };
  if (a.income < 3000) return { refused: 'NOT_ELIGIBLE', rule: 'monthly_income' };
  if ((a.monthsInJob ?? 36) < 6) return { refused: 'NOT_ELIGIBLE', rule: 'months_in_job' };
  if (a.transfer === 'no' && f.programType !== 'income_surrogate') return { refused: 'NOT_ELIGIBLE', rule: 'salary_transfer' };
  const ageCapMonths = a.age !== undefined ? (60 - a.age) * 12 : Infinity;
  const tenor = Math.min(Math.max(a.tenor, f.minMonths), f.maxMonths, ageCapMonths);
  if (tenor < f.minMonths) return { refused: 'AGE_AT_MATURITY' };
  const income = a.income * ((a.incomeFactorPct ?? 100) / 100);
  const cap = f.dbrBands
    ? Number((f.dbrBands.find((b) => b.upToIncomeEGP === null || income <= Number(b.upToIncomeEGP)) ?? f.dbrBands[f.dbrBands.length - 1]!).capPercent)
    : f.dbrCap;
  const room = (income * cap) / 100 - a.debts;
  if (room <= 0) return { refused: 'OBLIGATIONS_EXCEED_ALLOWANCE' };
  if (a.request < f.minAmount) return { refused: 'REQUESTED_BELOW_PROGRAM_MIN_AMOUNT' };
  const fee = 1 + f.adminFeePct / 100;
  const maxOffered = f.basis === 'flat' ? pvFlat(room, f.rate, tenor) : pvAnnuity(room, f.rate, tenor);
  // A financed-share cap: the cash is at most that share of the car's price.
  const ltvCash = f.ltvPercent !== undefined && a.carPrice !== undefined ? (a.carPrice * f.ltvPercent) / 100 : Infinity;
  const wantCash = Math.min(a.request, ltvCash);
  const wantOffered = wantCash * fee;
  if (wantOffered <= maxOffered) {
    const offered = Math.round(wantOffered * 100) / 100;
    // The term was cut to the program's ceiling: the engine reports that as the binding limit.
    const binding =
      wantCash < a.request ? 'ltv_ceiling' : a.tenor > f.maxMonths && tenor === f.maxMonths ? 'tenor_max' : 'requested_amount';
    return { tenor, offered, cash: wantCash, instalment: instalmentFor(offered, f.rate, tenor, f.basis), binding, dbrCap: cap };
  }
  const cash = maxOffered / fee;
  return { tenor, offered: maxOffered, cash, instalment: room, binding: 'dbr_affordability', dbrCap: cap };
}

/**
 * A MORTGAGE, worked out by the client's calculator (v37.14.0): no fees financed, no I-Score,
 * no shrinking — the amount asked is checked against three limits and the bank is hidden when
 * one fails, with the most the applicant could borrow at this rate and term.
 *   most = min(value × ltv, max(0, min(income × instCap, income × dbrCap − debts)) × factor)
 */
function expectedMortgage(
  f: Fixture,
  a: { income: number; debts: number; request: number; tenor: number; unitValue?: number; age?: number },
): { tenor: number; offered: number; cash: number; instalment: number; binding: string; dbrCap: number } | { refused: string; failed: string[]; most: number } {
  const ageCapMonths = a.age !== undefined ? (60 - a.age) * 12 : Infinity;
  const tenor = Math.min(Math.max(a.tenor, f.minMonths), f.maxMonths, ageCapMonths);
  const inst = instalmentFor(a.request, f.rate, tenor, f.basis);
  const factor = a.request / inst; // principal per pound of instalment at this rate and term
  const roomInst = f.installmentCap !== undefined ? (a.income * f.installmentCap) / 100 : Infinity;
  const roomAll = (a.income * f.dbrCap) / 100 - a.debts;
  const cap = f.ltvPercent !== undefined && a.unitValue !== undefined ? (a.unitValue * f.ltvPercent) / 100 : Infinity;
  const most = Math.min(cap, Math.max(0, Math.min(roomInst, roomAll)) * factor);
  const failed: string[] = [];
  if (cap !== Infinity && a.request / a.unitValue! > f.ltvPercent! / 100 + 1e-9) failed.push('financed_share');
  if (f.installmentCap !== undefined && inst / a.income > f.installmentCap / 100 + 1e-9) failed.push('installment_cap');
  if ((a.debts + inst) / a.income > f.dbrCap / 100 + 1e-9) failed.push('debt_burden');
  if (failed.length) return { refused: 'MORTGAGE_LIMITS_NOT_MET', failed, most };
  return { tenor, offered: a.request, cash: a.request, instalment: inst, binding: 'requested_amount', dbrCap: f.dbrCap };
}

/** A mortgage offer against the client's calculator: figures to the pound, or hidden with the limits that failed and the most. */
function compareMortgage(label: string, m: Json | undefined, f: Fixture, exp: ReturnType<typeof expectedMortgage>): void {
  if (!m) { failures.push(`${label} — missing`); return; }
  if ('refused' in exp) {
    expect(label + ' hidden', m['figures'] === null && m['figuresUnavailableReason'] === exp.refused, `expected ${exp.refused}, got ${m['figures'] ? 'figures' : m['figuresUnavailableReason']}`);
    expect(label + ' failed limits', JSON.stringify(m['failedLimits'] ?? []) === JSON.stringify(exp.failed), `${JSON.stringify(m['failedLimits'])} ≠ ${JSON.stringify(exp.failed)}`);
    expect(label + ' most', near(+(m['maxAffordableAmountEGP'] ?? NaN), exp.most, 1), `${m['maxAffordableAmountEGP']} ≠ ${exp.most.toFixed(2)}`);
    return;
  }
  compare(label, m, f, exp);
  const fig = m['figures'] as Json | null;
  if (fig) expect(label + ' no fees', near(+fig['totalFeesEGP'], 0, 0.005), `fees ${fig['totalFeesEGP']} on a mortgage`);
}

async function partA(): Promise<void> {
  console.log('\n══ Part A — TESTING fixtures (exact expectations) ══');
  await ensureFixtures();

  // A program without its own I-Score table reads the platform default (the program page shows
  // it as platformIScoreTiers). A band is priced at the WEAKEST tier it overlaps.
  const platform = ((await ok('GET', '/bank-programs/TESTING-SIMPLE'))['platformIScoreTiers'] ?? null) as Fixture['iScoreTiers'] | null;
  const factorFor = (f: Fixture, [from, to]: [number, number]): number => {
    const tiers = f.iScoreTiers ?? platform;
    if (!tiers) return 100;
    const hit = tiers.bands
      .filter((t) => Number(t.fromInclusive) < to && (t.toExclusive === null || Number(t.toExclusive) > from))
      .map((t) => Number(t.incomeEGP));
    return hit.length ? Math.min(...hit) : 100;
  };

  const cases: { name: string; over: Record<string, string | number | string[] | undefined>; age: number; income: number; debts: number; request: number; tenor: number; months?: number; transfer?: 'yes' | 'no'; factor?: (f: Fixture) => number }[] = [
    // Shown only what they match (v36.0.0): each rule the TESTING programs state, failed once.
    { name: 'income 2,500 — below the 3,000 minimum', over: { monthly_income: 2500 }, age: 35, income: 2500, debts: 0, request: 100000, tenor: 60 },
    { name: '3 months in the job — below the 6 required', over: { months_in_current_job: 3 }, age: 35, income: 10000, debts: 0, request: 100000, tenor: 60, months: 3 },
    { name: 'cannot transfer the salary', over: { can_transfer_salary: 'no' }, age: 35, income: 10000, debts: 0, request: 100000, tenor: 60, transfer: 'no' },
    { name: 'age 65 — above the 60 maximum', over: {}, age: 65, income: 10000, debts: 0, request: 100000, tenor: 60 },
    { name: 'asks what income allows', over: {}, age: 35, income: 10000, debts: 0, request: 100000, tenor: 60 },
    { name: 'asks far more than income allows', over: { amount_requested: 2000000 }, age: 35, income: 10000, debts: 0, request: 2000000, tenor: 60 },
    { name: 'existing loan 2,000/month', over: { amount_requested: 2000000, current_loans: ['personal_loan'], obligation_personal_loan: 2000 }, age: 35, income: 10000, debts: 2000, request: 2000000, tenor: 60 },
    { name: 'card limit 100,000 (5% = 5,000/month)', over: { amount_requested: 2000000, current_loans: ['credit_cards'], credit_card_total_limit: 100000 }, age: 35, income: 10000, debts: 5000, request: 2000000, tenor: 60 },
    { name: 'term longer than any program allows', over: { repayment_period_months: 120 }, age: 35, income: 10000, debts: 0, request: 100000, tenor: 120 },
    { name: 'term shorter than the minimum', over: { repayment_period_months: 6 }, age: 35, income: 10000, debts: 0, request: 100000, tenor: 6 },
    { name: 'age 58 (ageMax 60 → 24 months)', over: {}, age: 58, income: 10000, debts: 0, request: 100000, tenor: 60 },
    { name: 'income 4,000 (bands: 30%)', over: { monthly_income: 4000, amount_requested: 2000000 }, age: 35, income: 4000, debts: 0, request: 2000000, tenor: 60 },
    { name: 'income 20,000 (bands: 50%)', over: { monthly_income: 20000, amount_requested: 2000000 }, age: 35, income: 20000, debts: 0, request: 2000000, tenor: 60 },
    { name: 'I-Score below 521', over: { amount_requested: 2000000, i_score_band: 'below_521' }, age: 35, income: 10000, debts: 0, request: 2000000, tenor: 60, factor: (f) => factorFor(f, [0, 521]) },
    { name: 'I-Score 521–625', over: { amount_requested: 2000000, i_score_band: 'from_521_to_625' }, age: 35, income: 10000, debts: 0, request: 2000000, tenor: 60, factor: (f) => factorFor(f, [521, 626]) },
  ];

  for (const c of cases) {
    const r = await simulate({ category: 'personal', age: c.age, programNameKey: NAME_KEY, answers: answers(c.over) });
    if (r['success'] !== true) {
      failures.push(`A · ${c.name} — request failed: ${JSON.stringify(r).slice(0, 200)}`);
      continue;
    }
    const listed = [...((r['data']['matches'] ?? []) as Json[]), ...((r['data']['hidden'] ?? []) as Json[])];
    expect(`A · ${c.name}`, listed.length === FIXTURES.length, `expected ${FIXTURES.length} TESTING programs, got ${listed.length}`);
    for (const f of FIXTURES) {
      const m = lookup(r, f.code);
      const label = `A · ${c.name} · ${f.code}`;
      if (!m) { failures.push(`${label} — missing`); continue; }
      const exp = expectedQuote(f, { income: c.income, debts: c.debts, request: c.request, tenor: c.tenor, age: c.age, ...(c.months !== undefined ? { monthsInJob: c.months } : {}), ...(c.transfer ? { transfer: c.transfer } : {}), ...(c.factor ? { incomeFactorPct: c.factor(f) } : {}) });
      const fig = m['figures'] as Json | null;
      if ('refused' in exp) {
        expect(label, fig === null && m['figuresUnavailableReason'] === exp.refused, `expected refusal ${exp.refused}, got ${fig ? 'figures' : m['figuresUnavailableReason']}`);
        if (exp.rule) expect(label + ' rule', ((m['failedRules'] ?? []) as string[]).includes(exp.rule), `expected rule ${exp.rule}, got ${JSON.stringify(m['failedRules'])}`);
        continue;
      }
      if (!fig) { failures.push(`${label} — expected figures, got ${m['figuresUnavailableReason']}`); continue; }
      expect(label + ' term', fig['effectiveTenorMonths'] === exp.tenor, `term ${fig['effectiveTenorMonths']} ≠ ${exp.tenor}`);
      expect(label + ' rate', near(+fig['effectiveRatePercent'], f.rate, 0.0001), `rate ${fig['effectiveRatePercent']} ≠ ${f.rate}`);
      expect(label + ' basis', fig['rateBasis'] === f.basis, `basis ${fig['rateBasis']} ≠ ${f.basis}`);
      expect(label + ' binding', fig['bindingConstraint'] === exp.binding, `binding ${fig['bindingConstraint']} ≠ ${exp.binding}`);
      expect(label + ' DBR cap', near(+fig['dbrCapPercent'], exp.dbrCap, 0.0001), `cap ${fig['dbrCapPercent']} ≠ ${exp.dbrCap}`);
      expect(label + ' instalment', near(+fig['monthlyInstallmentEGP'], exp.instalment, 1), `instalment ${fig['monthlyInstallmentEGP']} ≠ ${exp.instalment.toFixed(2)}`);
      expect(label + ' cash', near(+fig['cashToCustomerEGP'], exp.cash, 1), `cash ${fig['cashToCustomerEGP']} ≠ ${exp.cash.toFixed(2)}`);
      expect(label + ' loan', near(+fig['offeredAmountEGP'], exp.offered, 1), `loan ${fig['offeredAmountEGP']} ≠ ${exp.offered.toFixed(2)}`);
    }
  }

  // Order: each priority sorts the four TESTING programs by its own key.
  // lowest instalment → BANDS(20%) < ISCORE(22%) < SIMPLE(24%) on 60 months; FLAT is 48 months so higher.
  const orderCases: [string | undefined, string[]][] = [
    ['lowest_interest_rate', ['TESTING-FLAT', 'TESTING-BANDS', 'TESTING-ISCORE', 'TESTING-SIMPLE']],
    ['least_documentation_required', ['TESTING-FLAT', 'TESTING-ISCORE', 'TESTING-BANDS', 'TESTING-SIMPLE']],
    // Partner bank first (ISCORE's bank is featured), then fewest documents.
    ['fastest_approval', ['TESTING-ISCORE', 'TESTING-FLAT', 'TESTING-BANDS', 'TESTING-SIMPLE']],
    [undefined, ['TESTING-ISCORE', 'TESTING-FLAT', 'TESTING-BANDS', 'TESTING-SIMPLE']],
  ];
  for (const [prio, want] of orderCases) {
    const r = await simulate({ category: 'personal', age: 35, programNameKey: NAME_KEY, answers: answers(prio ? { priority_factor: prio } : {}) });
    const got = (r['data']?.['matches'] as Json[] | undefined)?.map((m) => m['programCode']) ?? [];
    expect(`A · order · ${prio ?? 'unanswered'}`, JSON.stringify(got) === JSON.stringify(want), `got ${got.join(' > ')}, want ${want.join(' > ')}`);
  }
  {
    const r = await simulate({ category: 'personal', age: 35, programNameKey: NAME_KEY, answers: answers({ priority_factor: 'lowest_monthly_installment' }) });
    const inst = (r['data']['matches'] as Json[]).map((m) => +m['monthlyInstallmentEGP']);
    expect('A · order · lowest_monthly_installment', inst.every((x, i) => i === 0 || inst[i - 1]! <= x), `instalments not ascending: ${inst.join(', ')}`);
  }
}

// ═════════════════════════════════════════════════════════════════════════════════════════════
// PART B — every live program, answered as its own name asks
// ═════════════════════════════════════════════════════════════════════════════════════════════
interface QBounds { min: number | null; max: number | null; step: number | null }

function pickNumber(code: string, b: QBounds | undefined, profile: Record<string, number>): number {
  if (profile[code] !== undefined) return profile[code]!;
  const min = b?.min ?? 0;
  const max = b?.max ?? min + 100;
  let v = min + (max - min) * 0.1;
  if (/year/.test(code) && max >= 2000) v = Math.min(max, 2024);
  if (b?.step) v = min + Math.round((v - min) / b.step) * b.step;
  return Math.max(min, Math.min(max, Math.round(v)));
}

function gateOpen(gate: Json | null, chosen: Map<string, string[]>): boolean {
  if (!gate) return true;
  const picked = chosen.get(gate['questionCode']);
  if (!picked) return false;
  if (gate['operator'] === 'equals') return picked.includes(gate['optionCode']);
  if (gate['operator'] === 'not_equals') return !picked.includes(gate['optionCode']);
  if (gate['operator'] === 'in') return (gate['optionCodes'] as string[]).some((c) => picked.includes(c));
  return false;
}

/** Each question's numeric bounds, loaded once from the pool. */
const BOUNDS = new Map<string, QBounds>();
async function loadBounds(): Promise<void> {
  if (BOUNDS.size > 0) return;
  const tree = (await ok('GET', '/questionnaire/tree')) as Json;
  for (const g of (tree['groups'] ?? tree) as Json[]) {
    for (const q of g['questions'] as Json[]) {
      BOUNDS.set(q['code'], {
        min: q['numericMinValue'] != null ? +q['numericMinValue'] : null,
        max: q['numericMaxValue'] != null ? +q['numericMaxValue'] : null,
        step: q['numericStep'] != null ? +q['numericStep'] : null,
      });
    }
  }
}

/** The questions a program name serves in a loan type, in order. */
async function servedQuestions(key: string, cat: string): Promise<Json[]> {
  const served = (await ok('GET', `/questionnaire/served?programNameKey=${key}`)) as Json[];
  const pages = (served.find((x) => x['category'] === cat)?.['pages'] ?? []) as Json[];
  return pages.flatMap((p) => p['questions'] as Json[]);
}

/** A sample applicant's answers, before any variant. */
const PROFILE: Record<string, number> = {
  monthly_income: 20000,
  amount_requested: 300000,
  repayment_period_months: 60,
  months_in_current_job: 36,
  car_price: 800000,
  car_down_payment: 200000,
  car_model_year: 2025,
  // Debts a real applicant might carry — not the middle of a 0–5,000,000 question.
  obligation_car_loan: 3000,
  obligation_personal_loan: 2000,
  obligation_mortgage: 4000,
  obligation_other: 1000,
  credit_card_total_limit: 50000,
  car_loan_original_tenor: 60,
  // Past half its term and booked with 50% down — what a cross-sell product asks of it.
  car_loan_instalments_paid: 36,
  car_loan_down_payment: 200000,
  how_much_was_the_car_loan_when_it_started: 400000,
};
const CHOICE: Record<string, string | string[]> = {
  current_loans: ['none'],
  i_score_band: 'above_625',
  can_transfer_salary: 'yes',
  additional_income: 'no',
  has_bank_statement: 'yes',
  residence_governorate: 'cairo',
  priority_factor: 'lowest_monthly_installment',
  car_fuel_type: 'petrol_diesel',
  car_category: 'japanese',
  what_brand_is_the_car: 'toyota',
};


/** The served questions of a name, answered: the base profile, then the variant's overrides. */
function buildAnswers(
  qs: Json[],
  numOver: Record<string, number>,
  choiceOver: Record<string, string | string[]>,
): Answer[] {
  const prof = { ...PROFILE, ...numOver };
  const pick: Record<string, string | string[]> = { ...CHOICE, ...choiceOver };
  const chosen = new Map<string, string[]>();
  const ans: Answer[] = [];
  for (let pass = 0; pass < 3; pass++) {
    for (const q of qs) {
      if (ans.some((a) => a.questionCode === q['code'])) continue;
      if (!gateOpen(q['enabledWhen'], chosen)) continue;
      const opts = (q['options'] as Json[]).map((o) => o['code'] as string);
      if (q['type'] === 'NUMERIC') ans.push(A(q['code'], pickNumber(q['code'], BOUNDS.get(q['code']), prof)));
      else if (q['type'] === 'TEXT') ans.push({ questionCode: q['code'], textValue: 'TESTING' });
      else if (q['type'] === 'MULTI_SELECT') {
        const want = ([] as string[]).concat(pick[q['code']] ?? []).filter((c) => opts.includes(c));
        const v = want.length ? want : opts.slice(0, 1);
        if (!v.length) continue;
        ans.push(A(q['code'], v));
        chosen.set(q['code'], v);
      } else {
        const want = pick[q['code']] as string | undefined;
        const v = want && opts.includes(want) ? want : opts[0];
        if (!v) continue;
        ans.push(A(q['code'], v));
        chosen.set(q['code'], [v]);
      }
    }
  }
  return ans;
}

async function partB(): Promise<void> {
  console.log('\n══ Part B — every live program, answered as its own name asks ══');
  await loadBounds();
  const programList: Json[] = [];
  for (let page = 1; page < 50; page++) {
    const r = await call('GET', `/bank-programs?pageSize=100&page=${page}`);
    if (r['success'] !== true) throw new Error('program list: ' + JSON.stringify(r).slice(0, 200));
    const rows = (Array.isArray(r['data']) ? r['data'] : (r['data']?.['items'] ?? [])) as Json[];
    programList.push(...rows);
    if (rows.length < 100) break;
  }
  const byCode = new Map<string, Json>();
  for (const p of programList) byCode.set(p['programCode'], p);
  const live = programList.filter((p) => p['active'] && !String(p['programCode']).startsWith('TESTING-'));

  const names = ((await ok('GET', '/enumerations?type=program_name')) as Json[]).filter((n) => n['active'] && n['key'] !== NAME_KEY);
  const quotedOnce = new Set<string>();
  const reasons = new Map<string, Set<string>>();
  let offers = 0;
  /** Run one applicant through a name; verify every offer; return the codes left unpriced. */
  const runAndCheck = async (cat: string, key: string, age: number, ans: Answer[], label: string): Promise<Set<string>> => {
    const unpriced = new Set<string>();
    const r = await simulate({ category: cat, age, programNameKey: key, answers: ans });
    const tag = `B · ${cat} · ${key}${label}`;
    if (r['success'] !== true) {
      failures.push(`${tag} — request failed: ${JSON.stringify(r).slice(0, 240)}`);
      return unpriced;
    }
    const requested = Number(ans.find((a) => a.questionCode === 'amount_requested')?.numericValue ?? Infinity);
    for (const h of (r['data']['hidden'] ?? []) as Json[]) {
      unpriced.add(h['programCode']);
      const set = reasons.get(h['programCode']) ?? new Set<string>();
      set.add(`${h['reason']}${h['failedRules'] ? ' ' + JSON.stringify(h['failedRules']) : ''}`);
      reasons.set(h['programCode'], set);
    }
    for (const m of r['data']['matches'] as Json[]) {
      const code = m['programCode'] as string;
      const f = m['figures'] as Json | null;
      if (!f) {
        unpriced.add(code);
        const set = reasons.get(code) ?? new Set<string>();
        set.add(`${m['figuresUnavailableReason']}${m['missingFactKeys'] ? ' ' + JSON.stringify(m['missingFactKeys']) : ''}`);
        reasons.set(code, set);
        continue;
      }
      quotedOnce.add(code);
      offers++;
      const L = `${tag} · ${code}`;
      const P = +f['offeredAmountEGP'];
      const inst = +f['monthlyInstallmentEGP'];
      const nM = f['effectiveTenorMonths'] as number;
      const rate = +f['effectiveRatePercent'];
      const want = instalmentFor(P, rate, nM, f['rateBasis']);
      expect(L + ' instalment', near(want, inst, 0.05), `${inst} ≠ ${want.toFixed(2)} (${f['rateBasis']} ${rate}% ${nM}m on ${P})`);
      expect(L + ' cash+fees', near(+f['cashToCustomerEGP'] + +f['totalFeesEGP'], P), `${f['cashToCustomerEGP']} + ${f['totalFeesEGP']} ≠ ${P}`);
      // The FINANCED lines only; the car-insurance lines beside them are a disclosure, paid apart.
      const fees = (f['fees'] ?? {}) as Json;
      const feeLines = ['adminFeeEGP', 'stampDutyEGP', 'lifeInsuranceEGP', 'collateralFeeEGP'].reduce((sum, k) => sum + (+fees[k] || 0), 0);
      expect(L + ' fee lines', near(feeLines, +f['totalFeesEGP']), `lines ${feeLines.toFixed(2)} ≠ ${f['totalFeesEGP']}`);
      expect(L + ' total payable', near(inst * nM, +f['totalPayableEGP'], 0.5), `${f['totalPayableEGP']} ≠ ${(inst * nM).toFixed(2)}`);
      expect(L + ' cost of credit', near(+f['totalPayableEGP'] - +f['cashToCustomerEGP'], +f['totalCostOfCreditEGP'], 0.5), 'payable − cash ≠ cost of credit');
      if (f['dbrPercent'] != null && f['dbrCapPercent'] != null) {
        expect(L + ' DBR', +f['dbrPercent'] <= +f['dbrCapPercent'] + 0.01, `${f['dbrPercent']}% over cap ${f['dbrCapPercent']}%`);
      }
      expect(L + ' not over request', +f['cashToCustomerEGP'] <= requested + 0.5, `cash ${f['cashToCustomerEGP']} > requested ${requested}`);
      // What the customer RECEIVES never passes the stated maximum. (The figure is the loan when
      // the debt ratio binds and the cash when a ceiling does — reported, not asserted.)
      expect(L + ' within max affordable', +f['cashToCustomerEGP'] <= +f['maxAffordableAmountEGP'] + 0.5, `cash ${f['cashToCustomerEGP']} > max affordable ${f['maxAffordableAmountEGP']}`);
      const p = byCode.get(code);
      if (p) {
        const t = p['tenor'] ?? {};
        if (t['maxMonths'] != null) expect(L + ' term ≤ program max', nM <= +t['maxMonths'], `${nM} > ${t['maxMonths']}`);
        const lim = p['loanLimits'] ?? {};
        if (lim['maxAmountEGP'] != null) expect(L + ' loan ≤ program max', P <= +lim['maxAmountEGP'] + 0.5, `${P} > ${lim['maxAmountEGP']}`);
        const base = p['pricing']?.['baseRatePercent'];
        const hasTables = Object.keys(p['pricing'] ?? {}).some((k) => /^rateBy|Bands|Tiers/.test(k)) || p['plansSource'] != null;
        if (base != null && !hasTables) expect(L + ' rate = program rate', near(rate, +base, 0.0001), `rate ${rate} ≠ program ${base}`);
      }
    }
    return unpriced;
  };

  for (const n of names) {
    for (const cat of (n['categories'] ?? []) as string[]) {
      const served = (await ok('GET', `/questionnaire/served?programNameKey=${n['key']}`)) as Json[];
      const pages = (served.find((x) => x['category'] === cat)?.['pages'] ?? []) as Json[];
      const qs = pages.flatMap((p) => p['questions'] as Json[]);
      let left = await runAndCheck(cat, n['key'], 35, buildAnswers(qs, {}, {}), '');
      if (left.size === 0) continue;

      // Anything still unpriced: other applicants a real customer could be — younger, a dearer,
      // older or electric car, each kind of existing debt, and each answer of this name's own
      // choice questions. Every offer they produce is verified the same way.
      const variants: { label: string; age: number; num: Record<string, number>; pick: Record<string, string | string[]> }[] = [
        { label: ' [age 25]', age: 25, num: {}, pick: {} },
        { label: ' [income 60,000]', age: 35, num: { monthly_income: 60000 }, pick: {} },
        { label: ' [age 55]', age: 55, num: {}, pick: {} },
        { label: ' [car 3M, 1M down]', age: 35, num: { car_price: 3000000, car_down_payment: 1000000 }, pick: {} },
        { label: ' [2018 used car]', age: 35, num: { car_model_year: 2018 }, pick: { car_condition: 'used' } },
        { label: ' [electric car]', age: 35, num: {}, pick: { car_fuel_type: 'electric' } },
        // A used-car table may want 40%+ down: half down on a 2020 car, and on an electric one.
        { label: ' [2020 used car, 50% down]', age: 35, num: { car_model_year: 2020, car_down_payment: 400000, amount_requested: 400000 }, pick: { car_condition: 'used' } },
        { label: ' [electric, 50% down]', age: 35, num: { car_down_payment: 400000, amount_requested: 400000 }, pick: { car_fuel_type: 'electric' } },
      ];
      const debtQ = qs.find((q) => q['code'] === 'current_loans');
      for (const o of (debtQ?.['options'] ?? []) as Json[]) {
        if (o['code'] !== 'none') variants.push({ label: ` [debt: ${o['code']}]`, age: 35, num: {}, pick: { current_loans: [o['code']] } });
      }
      for (const q of qs) {
        if (q['type'] !== 'SINGLE_SELECT' || CHOICE[q['code']] !== undefined) continue;
        for (const o of (q['options'] as Json[]).slice(1)) {
          variants.push({ label: ` [${q['code']}=${o['code']}]`, age: 35, num: {}, pick: { [q['code']]: o['code'] } });
        }
      }
      for (const v of variants.slice(0, 60)) {
        if (left.size === 0) break;
        await runAndCheck(cat, n['key'], v.age, buildAnswers(qs, v.num, v.pick), v.label);
        left = new Set([...left].filter((c) => !quotedOnce.has(c)));
      }
    }
  }
  const neverQuoted = live.filter((p) => !quotedOnce.has(p['programCode']));
  console.log(`  ${names.length} program names · ${offers} offers checked · ${quotedOnce.size}/${live.length} live programs quoted at least once`);
  if (neverQuoted.length) {
    console.log('  live programs that never produced figures (with the reason the engine gave):');
    for (const p of neverQuoted) console.log(`    - ${p['programCode']} (${p['productCategory']}, ${p['programType']}): ${[...(reasons.get(p['programCode']) ?? new Set(['not listed under any name']))].join(' | ')}`);
  }
}

// ═════════════════════════════════════════════════════════════════════════════════════════════
// PART D — TESTING programs in every loan type + a no-payslip one; settings changed → result follows
// ═════════════════════════════════════════════════════════════════════════════════════════════
const NOPAY_NAME_KEY = 'testing_no_payslip';
const EXTRA_FIXTURES: Fixture[] = [
  // Car: at most 80% of the car's price is financed.
  { code: 'TESTING-CAR', friendly: 'TESTING Car', category: 'car', rate: 18, basis: 'reducing', minMonths: 12, maxMonths: 60, minAmount: 10000, maxAmount: 5000000, dbrCap: 50, ltvPercent: 80, adminFeePct: 1, docs: DOCS },
  // Mortgage: the client's calculator (v37.14.0) — 24.5%, up to 30 years, 80% of the unit's value,
  // this instalment ≤ 40% of income, all instalments ≤ 50%. The 1% admin fee is NOT financed.
  { code: 'TESTING-MORTGAGE', friendly: 'TESTING Mortgage', category: 'mortgage', rate: 24.5, basis: 'reducing', minMonths: 60, maxMonths: 360, minAmount: 100000, maxAmount: 10000000, dbrCap: 50, installmentCap: 40, ltvPercent: 80, adminFeePct: 1, docs: DOCS },
  // Business: a 36-month ceiling — the term binds.
  { code: 'TESTING-BUSINESS', friendly: 'TESTING Business', category: 'business', rate: 21, basis: 'reducing', minMonths: 12, maxMonths: 36, minAmount: 50000, maxAmount: 3000000, dbrCap: 50, adminFeePct: 1, docs: DOCS },
  // No payslip: the card-limit product, this bank counting 40% of the limit as income.
  { code: 'TESTING-NOPAY', friendly: 'TESTING No Payslip', category: 'personal', nameKey: NOPAY_NAME_KEY, programType: 'income_surrogate',
    incomeAssumption: { wayId: 'primary', amounts: 'own', strategy: 'steps', stepParams: { primary: { scalar: { unit: 'percent', value: '40' } } } },
    rate: 20, basis: 'reducing', minMonths: 12, maxMonths: 60, minAmount: 10000, maxAmount: 1000000, dbrCap: 50, adminFeePct: 1, docs: DOCS.slice(0, 1) },
];

/** Compare one returned offer against what was worked out by hand. */
function compare(label: string, m: Json | undefined, f: Fixture, exp: ReturnType<typeof expectedQuote>): void {
  if (!m) { failures.push(`${label} — missing`); return; }
  const fig = m['figures'] as Json | null;
  if ('refused' in exp) {
    expect(label, fig === null && m['figuresUnavailableReason'] === exp.refused, `expected refusal ${exp.refused}, got ${fig ? 'figures' : m['figuresUnavailableReason']}`);
    return;
  }
  if (!fig) { failures.push(`${label} — expected figures, got ${m['figuresUnavailableReason']} ${JSON.stringify(m['missingFactKeys'] ?? '')}`); return; }
  expect(label + ' term', fig['effectiveTenorMonths'] === exp.tenor, `term ${fig['effectiveTenorMonths']} ≠ ${exp.tenor}`);
  expect(label + ' rate', near(+fig['effectiveRatePercent'], f.rate, 0.0001), `rate ${fig['effectiveRatePercent']} ≠ ${f.rate}`);
  expect(label + ' binding', fig['bindingConstraint'] === exp.binding, `binding ${fig['bindingConstraint']} ≠ ${exp.binding}`);
  expect(label + ' DBR cap', near(+fig['dbrCapPercent'], exp.dbrCap, 0.0001), `cap ${fig['dbrCapPercent']} ≠ ${exp.dbrCap}`);
  expect(label + ' instalment', near(+fig['monthlyInstallmentEGP'], exp.instalment, 1), `instalment ${fig['monthlyInstallmentEGP']} ≠ ${exp.instalment.toFixed(2)}`);
  expect(label + ' cash', near(+fig['cashToCustomerEGP'], exp.cash, 1), `cash ${fig['cashToCustomerEGP']} ≠ ${exp.cash.toFixed(2)}`);
  expect(label + ' loan', near(+fig['offeredAmountEGP'], exp.offered, 1), `loan ${fig['offeredAmountEGP']} ≠ ${exp.offered.toFixed(2)}`);
}

async function partD(): Promise<void> {
  console.log('\n══ Part D — TESTING car / mortgage / business / no-payslip, and settings changed → result follows ══');
  // The TESTING name offered under all four loan types; a TESTING no-payslip name on the card-limit product.
  const names = (await ok('GET', '/enumerations?type=program_name')) as Json[];
  const loans = names.find((n) => n['key'] === NAME_KEY)!;
  if (((loans['categories'] ?? []) as string[]).length < 4) {
    await ok('PUT', `/enumerations/${loans['id']}/categories`, { categories: ['personal', 'car', 'mortgage', 'business'] });
  }
  let nopay = names.find((n) => n['key'] === NOPAY_NAME_KEY);
  if (!nopay) {
    nopay = await ok('POST', '/enumerations', { type: 'program_name', key: NOPAY_NAME_KEY, labelEn: 'TESTING No Payslip', labelAr: 'TESTING بدون مفردات مرتب', incomeBases: ['no_payslip'], categories: ['personal'], surrogateProductKey: 'card_limit_share' });
  } else if (!nopay['active']) {
    await ok('PATCH', `/enumerations/${nopay['id']}`, { active: true });
  }
  const bank1 = ((await ok('GET', '/banks')) as Json[]).find((b) => b['nameEnglish'] === bankNameOf(0))!;
  for (const f of EXTRA_FIXTURES) await upsertFixture(f, bankNameOf(0), bank1['id']);

  const fx = (code: string): Fixture => EXTRA_FIXTURES.find((f) => f.code === code)!;
  const one = async (cat: string, key: string, over: Record<string, string | number | string[] | undefined>, code: string) =>
    lookup(await simulate({ category: cat, age: 35, programNameKey: key, answers: answers(over) }), code);

  // Car: 1,000,000 car, 100,000 down → asks 900,000; 80% of the price is 800,000.
  const car = { amount_requested: 900000, monthly_income: 50000, car_price: 1000000, car_down_payment: 100000, car_model_year: 2025, car_category: 'japanese', what_brand_is_the_car: 'toyota', car_fuel_type: 'petrol_diesel' };
  compare('D · car · 80% of the price', await one('car', NAME_KEY, car, 'TESTING-CAR'), fx('TESTING-CAR'),
    expectedQuote(fx('TESTING-CAR'), { income: 50000, debts: 0, request: 900000, tenor: 60, age: 35, carPrice: 1000000 }));
  // Mortgage: the client's own test cases — a 6,500,000 unit, 20 years, 200,000 income,
  // 20,000 a month already paid. 5,000,000 → hidden (102,888 is 51.4% of income; 61.4% with the
  // rest), most 3,887,713; 3,500,000 → offered as asked, 72,022 a month.
  const mtg = { mortgage_unit_value: 6500000, monthly_income: 200000, repayment_period_months: 240, current_loans: ['personal_loan'], obligation_personal_loan: 20000 };
  const mtgAt = { income: 200000, debts: 20000, tenor: 240, unitValue: 6500000, age: 35 };
  compareMortgage('D · mortgage · client case 1 (5,000,000 → over two limits)', await one('mortgage', NAME_KEY, { ...mtg, amount_requested: 5000000 }, 'TESTING-MORTGAGE'), fx('TESTING-MORTGAGE'),
    expectedMortgage(fx('TESTING-MORTGAGE'), { ...mtgAt, request: 5000000 }));
  compareMortgage('D · mortgage · client case 2 (3,500,000 → fits)', await one('mortgage', NAME_KEY, { ...mtg, amount_requested: 3500000 }, 'TESTING-MORTGAGE'), fx('TESTING-MORTGAGE'),
    expectedMortgage(fx('TESTING-MORTGAGE'), { ...mtgAt, request: 3500000 }));
  // More than 80% of the unit's value: the financed-share limit fails too.
  compareMortgage('D · mortgage · 5,400,000 of 6,500,000 (83%)', await one('mortgage', NAME_KEY, { ...mtg, amount_requested: 5400000 }, 'TESTING-MORTGAGE'), fx('TESTING-MORTGAGE'),
    expectedMortgage(fx('TESTING-MORTGAGE'), { ...mtgAt, request: 5400000 }));
  // Business: asks 60 months; the program stops at 36.
  compare('D · business · term ceiling', await one('business', NAME_KEY, { amount_requested: 500000, monthly_income: 40000, repayment_period_months: 60 }, 'TESTING-BUSINESS'), fx('TESTING-BUSINESS'),
    expectedQuote(fx('TESTING-BUSINESS'), { income: 40000, debts: 0, request: 500000, tenor: 60, age: 35 }));
  // No payslip: no salary asked; a 100,000 card limit → 40% = 40,000 income, and the card is a
  // 5% (5,000) monthly debt.
  const np = { monthly_income: undefined, current_loans: ['credit_cards'], credit_card_total_limit: 100000 };
  compare('D · no payslip · fits', await one('personal', NOPAY_NAME_KEY, { ...np, amount_requested: 300000 }, 'TESTING-NOPAY'), fx('TESTING-NOPAY'),
    expectedQuote(fx('TESTING-NOPAY'), { income: 40000, debts: 5000, request: 300000, tenor: 60, age: 35 }));
  compare('D · no payslip · debt ratio binds', await one('personal', NOPAY_NAME_KEY, { ...np, amount_requested: 2000000 }, 'TESTING-NOPAY'), fx('TESTING-NOPAY'),
    expectedQuote(fx('TESTING-NOPAY'), { income: 40000, debts: 5000, request: 2000000, tenor: 60, age: 35 }));

  // Settings changed on a TESTING program → the very next quote follows; then put back.
  const base = FIXTURES[0]!;
  const bankA = ((await ok('GET', '/banks')) as Json[]).find((b) => b['nameEnglish'] === bankNameOf(0))!;
  const changes: [string, Partial<Fixture>, Record<string, string | number | string[] | undefined>, { request: number; tenor: number }][] = [
    ['rate 24% → 30%', { rate: 30 }, {}, { request: 100000, tenor: 60 }],
    ['longest term 60 → 36', { maxMonths: 36 }, {}, { request: 100000, tenor: 60 }],
    ['debt-ratio cap 50% → 40%', { dbrCap: 40 }, { amount_requested: 2000000 }, { request: 2000000, tenor: 60 }],
    ['admin fee 1% → 2%', { adminFeePct: 2 }, {}, { request: 100000, tenor: 60 }],
    ['largest loan → 50,000', { maxAmount: 50000 }, {}, { request: 100000, tenor: 60 }],
  ];
  try {
    for (const [what, patch, over, a] of changes) {
      const changed = { ...base, ...patch };
      await upsertFixture(changed, bankNameOf(0), bankA['id']);
      const m = await one('personal', NAME_KEY, over, base.code);
      let exp = expectedQuote(changed, { income: 10000, debts: 0, request: Math.min(a.request, changed.maxAmount), tenor: a.tenor, age: 35 });
      // A request above the program's largest loan is cut to it — the program_max limit.
      if (patch.maxAmount !== undefined && !('refused' in exp)) exp = { ...exp, binding: 'program_max' };
      compare(`D · change · ${what}`, m, changed, exp);
    }
  } finally {
    await upsertFixture(base, bankNameOf(0), bankA['id']);
  }

  // Client case 3: the same 5,000,000 at 18% → 77,166 a month (38.6%; 48.6% with the rest) — it fits.
  const mtg18 = { ...fx('TESTING-MORTGAGE'), rate: 18 };
  try {
    await upsertFixture(mtg18, bankNameOf(0), bankA['id']);
    compareMortgage('D · mortgage · client case 3 (5,000,000 at 18% → fits)', await one('mortgage', NAME_KEY, { ...mtg, amount_requested: 5000000 }, 'TESTING-MORTGAGE'), mtg18,
      expectedMortgage(mtg18, { ...mtgAt, request: 5000000 }));
  } finally {
    await upsertFixture(fx('TESTING-MORTGAGE'), bankNameOf(0), bankA['id']);
  }
}

// ═════════════════════════════════════════════════════════════════════════════════════════════
// PART F — auto loans with many questions: plans by deposit, both Car Buyers methods, the Loan
// Engine's rules and conditions. TESTING programs, exact expectations worked out by hand.
// ═════════════════════════════════════════════════════════════════════════════════════════════
const AUTO_NAME_KEY = 'testing_auto_buyers';
// v37.0.0: the car is category → brand; a category is read through the brand's class.
const BRAND_Q = 'what_brand_is_the_car';
const CATEGORY_AXIS = { factKey: BRAND_Q, via: 'parentClass' };
const DP = { factKey: 'car_down_payment_percent' };
const band = (from: string, to: string | null): Json => ({ fromInclusive: from, toExclusive: to });
const AUTO_FIXTURES: Fixture[] = [
  // Payslip used-car card: rate and financed share by deposit, the car's age at the end of the
  // loan by category (through the brand's class); a condition and a term rule added below
  // through the Loan Engine.
  { code: 'TESTING-AUTO-PLANS', friendly: 'TESTING Auto Plans', category: 'car', rate: 20, basis: 'reducing', minMonths: 12, maxMonths: 84,
    minAmount: 50000, maxAmount: 5000000, dbrCap: 50, adminFeePct: 1, docs: DOCS,
    extra: {
      pricing: { rateByFact: { axes: [DP], onNoMatch: 'reject', cells: [
        { keys: [band('30', '50')], value: '15' }, { keys: [band('50', null)], value: '13' } ] } },
      loanLimits: { ltvCeilingByFact: { axes: [DP], onNoMatch: 'reject', cells: [
        { keys: [band('30', '50')], value: '70' }, { keys: [band('50', null)], value: '50' } ] } },
      tenor: { maxCarAgeAtEndYearsByFact: { axes: [CATEGORY_AXIS], onNoMatch: 'reject', cells: [
        { keys: [{ key: 'european' }], value: '14' }, { keys: [{ key: 'chinese' }], value: '10' } ] } },
    } },
  // No payslip, the Car Buyers product's DOWN-PAYMENT way: income = deposit / 3.6.
  { code: 'TESTING-AUTO-DP', friendly: 'TESTING Auto Down Payment', category: 'car', nameKey: AUTO_NAME_KEY, programType: 'income_surrogate',
    incomeAssumption: { wayId: 'primary', amounts: 'own', strategy: 'steps', stepParams: { primary: { scalar: { unit: 'multiplier', value: '3.6' } } } },
    rate: 20, basis: 'reducing', minMonths: 12, maxMonths: 84, minAmount: 50000, maxAmount: 5000000, dbrCap: 50, adminFeePct: 1, docs: DOCS.slice(0, 1),
    extra: {
      pricing: { rateByFact: { axes: [DP], onNoMatch: 'reject', cells: [
        { keys: [band('20', '40')], value: '12' }, { keys: [band('40', null)], value: '10' } ] } },
      loanLimits: { ltvCeilingByFact: { axes: [DP], onNoMatch: 'reject', cells: [
        { keys: [band('20', '40')], value: '80' }, { keys: [band('40', null)], value: '60' } ] } },
    } },
  // No payslip, the SAVINGS way: instalment buyer / 6, cash buyer / 10.
  { code: 'TESTING-AUTO-SAVINGS', friendly: 'TESTING Auto Savings', category: 'car', nameKey: AUTO_NAME_KEY, programType: 'income_surrogate',
    incomeAssumption: { wayId: 'alt', amounts: 'own', strategy: 'steps', stepParams: {
      alt: { scalar: { unit: 'multiplier', value: '6' } }, alt__cash_buyer: { scalar: { unit: 'multiplier', value: '10' } } } },
    rate: 18, basis: 'reducing', minMonths: 12, maxMonths: 84, minAmount: 50000, maxAmount: 5000000, dbrCap: 50, adminFeePct: 1, docs: DOCS.slice(0, 1),
    extra: { loanLimits: { ltvCeilingPercent: '80' } } },
  // A plain car program; every rule on it is written through the Loan Engine below — the
  // "any product with many questions" proof: brand, engine size, use, mileage, guarantor,
  // assembled or imported.
  { code: 'TESTING-AUTO-QUESTIONS', friendly: 'TESTING Auto Questions', category: 'car', rate: 20, basis: 'reducing', minMonths: 12, maxMonths: 84,
    minAmount: 50000, maxAmount: 5000000, dbrCap: 50, adminFeePct: 1, docs: DOCS },
  // Part G — the car pricing card (v37.0.0): rows by down payment; exceptions for a brand, electric
  // and a category, each written once per band on the card's axes (deposit, brand, fuel, category).
  // v37.2.0: a 0% band (80% and above) and lines on a category or brand WITH a fuel.
  { code: 'TESTING-CAR-PRICING', friendly: 'TESTING Car Pricing', category: 'car', rate: 25, basis: 'reducing', minMonths: 12, maxMonths: 96,
    minAmount: 50000, maxAmount: 5000000, dbrCap: 60, adminFeePct: 0, docs: DOCS,
    extra: (() => {
      const AX = [DP, { factKey: 'what_brand_is_the_car' }, { factKey: 'car_fuel_type' }, { factKey: 'what_brand_is_the_car', via: 'parentClass' }];
      const B = [band('10', '20'), band('20', '50'), band('50', '80'), band('80', null)];
      const cell = (b: Json, brand: string | null, fuel: string | null, cat: string | null, value: string): Json =>
        ({ keys: [b, brand && { key: brand }, fuel && { key: fuel }, cat && { key: cat }], value });
      return {
        pricing: {
          rateByFact: { axes: AX, onNoMatch: 'reject', cells: [
            cell(B[0]!, null, null, null, '20'), cell(B[1]!, null, null, null, '18'), cell(B[2]!, null, null, null, '15'),
            cell(B[3]!, null, null, null, '0'),
            ...B.map((b) => cell(b, 'bmw', null, null, '9')),
            cell(B[1]!, null, 'electric', null, '12'),
            cell(B[1]!, null, 'electric', 'european', '7'),
            cell(B[1]!, 'bmw', 'electric', null, '5'),
          ] },
          interestFreeYearsByFact: { axes: AX, onNoMatch: 'useFallback', cells: [cell(B[2]!, null, null, null, '2')] },
        },
        tenor: {
          maxMonthsByFact: { axes: AX, onNoMatch: 'useFallback', cells: [
            cell(B[1]!, null, null, 'european', '84'),
            ...B.map((b) => cell(b, null, 'electric', null, '60')),
            ...B.map((b) => cell(b, null, null, 'chinese', '72')),
          ] },
          maxVehicleAgeYearsByFact: { axes: AX, onNoMatch: 'useFallback', cells: B.map((b) => cell(b, null, null, 'chinese', '3')) },
        },
      };
    })() },
  // Part J (v37.2.0) — a NO-PAYSLIP USED-car program, priced on the card, with the oldest car it
  // finances by category (Chinese 5, Japanese 7, European 10), one brand above its category
  // (Mercedes-Benz 12) and the band's row for every other car (8).
  { code: 'TESTING-AUTO-OLDEST', friendly: 'TESTING Auto Oldest Car', category: 'car', nameKey: AUTO_NAME_KEY, programType: 'income_surrogate',
    carCondition: 'used',
    incomeAssumption: { wayId: 'primary', amounts: 'own', strategy: 'steps', stepParams: { primary: { scalar: { unit: 'multiplier', value: '3.6' } } } },
    rate: 20, basis: 'reducing', minMonths: 12, maxMonths: 84, minAmount: 50000, maxAmount: 5000000, dbrCap: 50, adminFeePct: 1, docs: DOCS.slice(0, 1),
    extra: (() => {
      const AX = [DP, { factKey: 'what_brand_is_the_car' }, { factKey: 'car_fuel_type' }, { factKey: 'what_brand_is_the_car', via: 'parentClass' }];
      const b = band('20', null);
      const cell = (brand: string | null, cat: string | null, value: string): Json =>
        ({ keys: [b, brand && { key: brand }, null, cat && { key: cat }], value });
      return {
        pricing: { rateByFact: { axes: AX, onNoMatch: 'reject', cells: [cell(null, null, '12')] } },
        tenor: { maxVehicleAgeYearsByFact: { axes: AX, onNoMatch: 'useFallback', cells: [
          cell(null, null, '8'), cell(null, 'chinese', '5'), cell(null, 'japanese', '7'), cell(null, 'european', '10'), cell('mercedes_benz', null, '12'),
        ] } },
      };
    })() },
];

interface AutoCase {
  label: string;
  code: string;
  key: string;
  over: Record<string, string | number | string[] | undefined>;
  rate?: number;
  term?: number;
  /** Cash to the customer, worked out by hand. */
  cash?: number;
  binding?: string;
  refused?: string;
  gate?: string;
}

async function partF(): Promise<void> {
  console.log('\n══ Part F — auto loans: plans by deposit, both Car Buyers methods, Loan Engine rules ══');
  // The TESTING no-payslip car name, sold on the Car Buyers product.
  const names = (await ok('GET', '/enumerations?type=program_name')) as Json[];
  let auto = names.find((n) => n['key'] === AUTO_NAME_KEY);
  if (!auto) {
    auto = await ok('POST', '/enumerations', { type: 'program_name', key: AUTO_NAME_KEY, labelEn: 'TESTING Auto Buyers', labelAr: 'TESTING مشترو السيارات', incomeBases: ['no_payslip'], categories: ['car'], surrogateProductKey: 'down_payment_income' });
  } else if (!auto['active']) {
    await ok('PATCH', `/enumerations/${auto['id']}`, { active: true });
  }
  const banks = (await ok('GET', '/banks')) as Json[];
  const bank = (i: number): Json => banks.find((b) => b['nameEnglish'] === bankNameOf(i))!;
  await upsertFixture(AUTO_FIXTURES[0]!, bankNameOf(1), bank(1)['id']);
  await upsertFixture(AUTO_FIXTURES[1]!, bankNameOf(1), bank(1)['id']);
  await upsertFixture(AUTO_FIXTURES[2]!, bankNameOf(2), bank(2)['id']);

  // The Loan Engine, as an operator would use it: a condition (no American car) and a term rule
  // on one answer (a BMW → 48 months at most).
  const plans = await ok('GET', '/bank-programs/TESTING-AUTO-PLANS');
  await ok('PUT', '/loan-engine/programs/TESTING-AUTO-PLANS/conditions', { expectedVersion: plans['version'], conditions: [
    { id: 'not_american', reasonCode: 'GATE_NOT_MET', anyOf: ['european', 'japanese', 'korean', 'chinese'].map((c) => ({ questionCode: 'car_category', criterion: { option: c } })) },
  ] });
  const again = await ok('GET', '/bank-programs/TESTING-AUTO-PLANS');
  await ok('PUT', `/loan-engine/questions/${BRAND_Q}/programs/TESTING-AUTO-PLANS/effects/max_term`, {
    expectedVersion: again['version'], onNoMatch: 'useFallback', rows: [{ criterion: { option: 'bmw' }, value: '48' }] });

  const year = new Date().getFullYear();
  const car = (price: number, down: number, more: Record<string, string | number | string[] | undefined> = {}) => ({
    monthly_income: 100000, car_price: price, car_down_payment: down, amount_requested: price - down,
    car_model_year: year - 3, car_category: 'european', [BRAND_Q]: 'volkswagen', car_fuel_type: 'petrol_diesel', ...more });
  const P = 'TESTING-AUTO-PLANS';
  const cases: AutoCase[] = [
    { label: '40% down', code: P, key: NAME_KEY, over: car(1000000, 400000), rate: 15, term: 60, cash: 600000 },
    { label: '60% down — 50% financed', code: P, key: NAME_KEY, over: car(1000000, 600000), rate: 13, cash: 400000 },
    { label: '35% asks more than 70%', code: P, key: NAME_KEY, over: { ...car(1000000, 350000), amount_requested: 800000 }, rate: 15, cash: 700000, binding: 'ltv_ceiling' },
    { label: '20% — below every row', code: P, key: NAME_KEY, over: car(1000000, 200000), refused: 'NO_RATE_FOR_ANSWER' },
    { label: 'Chinese car aged 6 asks 84 -> 48', code: P, key: NAME_KEY, over: car(1000000, 400000, { car_category: 'chinese', [BRAND_Q]: 'byd', car_model_year: year - 6, repayment_period_months: 84 }), rate: 15, term: 48 },
    { label: 'European car aged 15 — too old', code: P, key: NAME_KEY, over: car(1000000, 400000, { car_model_year: year - 15 }), refused: 'VEHICLE_NOT_ELIGIBLE' },
    { label: 'American car — condition refuses', code: P, key: NAME_KEY, over: car(1000000, 400000, { car_category: 'american', [BRAND_Q]: 'ford' }), refused: 'PRODUCT_RULE_GATE_FAILED', gate: 'GATE_NOT_MET' },
    { label: 'Japanese car — not on the age table', code: P, key: NAME_KEY, over: car(1000000, 400000, { car_category: 'japanese', [BRAND_Q]: 'toyota' }), refused: 'VEHICLE_NOT_ELIGIBLE' },
    { label: 'BMW asks 84 -> 48 (Loan Engine)', code: P, key: NAME_KEY, over: car(1000000, 400000, { [BRAND_Q]: 'bmw', repayment_period_months: 84 }), rate: 15, term: 48 },
    // Down-payment method: income = deposit / 3.6; the financed share binds at 60 months.
    { label: 'DP method 30% — 80% financed', code: 'TESTING-AUTO-DP', key: AUTO_NAME_KEY, over: { ...car(1000000, 300000), monthly_income: undefined }, rate: 12, term: 60, cash: 700000 },
    { label: 'DP method 50% — 60% financed', code: 'TESTING-AUTO-DP', key: AUTO_NAME_KEY, over: { ...car(1000000, 500000), monthly_income: undefined }, rate: 10, cash: 500000 },
    { label: 'DP method 15% — below every row', code: 'TESTING-AUTO-DP', key: AUTO_NAME_KEY, over: { ...car(1000000, 150000), monthly_income: undefined }, refused: 'NO_RATE_FOR_ANSWER' },
    // 3,000,000 car, 600,000 down over 12 months: income 166,666.67 -> 83,333.33 a month.
    { label: 'DP method — debt ratio binds over 12 months', code: 'TESTING-AUTO-DP', key: AUTO_NAME_KEY,
      over: { ...car(3000000, 600000), monthly_income: undefined, repayment_period_months: 12 }, rate: 12, term: 12,
      cash: pvAnnuity(600000 / 3.6 / 2, 12, 12) / 1.01, binding: 'dbr_affordability' },
    // Savings method: instalment buyer / 6, cash buyer / 10; 80% financed.
    { label: 'savings, instalment buyer — 80% financed', code: 'TESTING-AUTO-SAVINGS', key: AUTO_NAME_KEY,
      over: { ...car(1000000, 200000), monthly_income: undefined, total_savings: 600000, green_buyer_type: 'instalment_buyer' }, rate: 18, cash: 800000 },
    // Cash buyer: 600,000 / 10 = 60,000 -> 30,000 a month over 24 months.
    { label: 'savings, cash buyer — debt ratio binds over 24 months', code: 'TESTING-AUTO-SAVINGS', key: AUTO_NAME_KEY,
      over: { ...car(1000000, 200000), monthly_income: undefined, total_savings: 600000, green_buyer_type: 'cash_buyer', repayment_period_months: 24 },
      rate: 18, term: 24, cash: pvAnnuity(30000, 18, 24) / 1.01, binding: 'dbr_affordability' },
  ];
  for (const c of cases) {
    const m = lookup(await simulate({ category: 'car', age: 35, programNameKey: c.key, answers: answers(c.over) }), c.code);
    const label = `F · ${c.label}`;
    if (!m) { failures.push(`${label} — program missing`); continue; }
    const fig = m['figures'] as Json | null;
    if (c.refused) {
      expect(label, fig === null && m['figuresUnavailableReason'] === c.refused, `expected ${c.refused}, got ${fig ? 'figures' : m['figuresUnavailableReason']}`);
      if (c.gate) expect(label + ' reason', m['gateReasonCode'] === c.gate, `reason ${m['gateReasonCode']}`);
      continue;
    }
    if (!fig) { failures.push(`${label} — expected figures, got ${m['figuresUnavailableReason']} ${JSON.stringify(m['missingFactKeys'] ?? '')}`); continue; }
    if (c.rate !== undefined) expect(label + ' rate', near(+fig['effectiveRatePercent'], c.rate, 0.0001), `rate ${fig['effectiveRatePercent']} ≠ ${c.rate}`);
    if (c.term !== undefined) expect(label + ' term', fig['effectiveTenorMonths'] === c.term, `term ${fig['effectiveTenorMonths']} ≠ ${c.term}`);
    if (c.cash !== undefined) expect(label + ' cash', near(+fig['cashToCustomerEGP'], c.cash, 1), `cash ${fig['cashToCustomerEGP']} ≠ ${c.cash.toFixed(2)}`);
    if (c.binding !== undefined) expect(label + ' binding', fig['bindingConstraint'] === c.binding, `binding ${fig['bindingConstraint']} ≠ ${c.binding}`);
  }

  // The simulator's deposit rows: the payslip card quoted at 30%, 40% and 50%, the applicant's marked.
  const sim = await simulate({ category: 'car', age: 35, programNameKey: NAME_KEY, answers: answers(car(1000000, 400000)) });
  const rows = ((lookup(sim, P)?.['depositRows'] ?? []) as Json[]).map((r) => `${r['fromPercent']}${r['current'] ? '*' : ''}:${r['effectiveRatePercent'] === null ? r['unavailableReason'] : +r['effectiveRatePercent']}`);
  expect('F · deposit rows', rows.join(' ') === '30*:15 50:13', `rows ${rows.join(' ')}`);

  // ── A rate by brand, written through the Loan Engine ──
  const Q = 'TESTING-AUTO-QUESTIONS';
  await upsertFixture(AUTO_FIXTURES[3]!, bankNameOf(3), bank(3)['id']);
  const qNow = await ok('GET', `/bank-programs/${Q}`);
  await ok('PUT', `/loan-engine/questions/${BRAND_Q}/programs/${Q}/effects/rate`, { expectedVersion: qNow['version'], onNoMatch: 'useFallback',
    rows: [{ criterion: { option: 'toyota' }, value: '14' }, { criterion: { option: 'mercedes_benz' }, value: '17' }] });
  const usualCases: AutoCase[] = [
    { label: 'brand · Toyota → 14%', code: Q, key: NAME_KEY, over: car(1000000, 400000, { car_category: 'japanese', [BRAND_Q]: 'toyota' }), rate: 14, term: 60, cash: 600000 },
    { label: 'brand · Mercedes-Benz → 17%', code: Q, key: NAME_KEY, over: car(1000000, 400000, { [BRAND_Q]: 'mercedes_benz' }), rate: 17 },
    { label: 'brand · a brand with no row → the program 20%', code: Q, key: NAME_KEY, over: car(1000000, 400000, { car_category: 'korean', [BRAND_Q]: 'kia' }), rate: 20 },
  ];
  for (const c of usualCases) {
    const m = lookup(await simulate({ category: 'car', age: 35, programNameKey: c.key, answers: answers(c.over) }), c.code);
    const label = `F · ${c.label}`;
    if (!m) { failures.push(`${label} — program missing`); continue; }
    const fig = m['figures'] as Json | null;
    if (c.refused) {
      expect(label, fig === null && m['figuresUnavailableReason'] === c.refused, `expected ${c.refused}, got ${fig ? 'figures' : m['figuresUnavailableReason']}`);
      if (c.gate) expect(label + ' reason', m['gateReasonCode'] === c.gate, `reason ${m['gateReasonCode']}`);
      continue;
    }
    if (!fig) { failures.push(`${label} — expected figures, got ${m['figuresUnavailableReason']} ${JSON.stringify(m['missingFactKeys'] ?? '')}`); continue; }
    if (c.rate !== undefined) expect(label + ' rate', near(+fig['effectiveRatePercent'], c.rate, 0.0001), `rate ${fig['effectiveRatePercent']} ≠ ${c.rate}`);
    if (c.term !== undefined) expect(label + ' term', fig['effectiveTenorMonths'] === c.term, `term ${fig['effectiveTenorMonths']} ≠ ${c.term}`);
    if (c.cash !== undefined) expect(label + ' cash', near(+fig['cashToCustomerEGP'], c.cash, 1), `cash ${fig['cashToCustomerEGP']} ≠ ${c.cash.toFixed(2)}`);
    if (c.binding !== undefined) expect(label + ' binding', fig['bindingConstraint'] === c.binding, `binding ${fig['bindingConstraint']} ≠ ${c.binding}`);
  }
  // The brand a bank now reads is asked on that program's name.
  const served = await ok('GET', `/questionnaire/served?category=car&programNameKey=${NAME_KEY}`);
  expect(`F · brand is asked`, JSON.stringify(served).includes(BRAND_Q), 'not served');
}

// ═════════════════════════════════════════════════════════════════════════════════════════════
// PART C — live programs priced simply from their own settings: exact expectations
// ═════════════════════════════════════════════════════════════════════════════════════════════
const ONLY = (o: Json | null | undefined, keys: string[]): boolean => Object.keys(o ?? {}).every((k) => keys.includes(k));

async function partC(): Promise<void> {
  console.log('\n══ Part C — live programs priced from their own settings, expected figures worked out by hand ══');
  const list: Json[] = [];
  for (let page = 1; page < 50; page++) {
    const r = await call('GET', `/bank-programs?pageSize=100&page=${page}`);
    const rows = (Array.isArray(r['data']) ? r['data'] : (r['data']?.['items'] ?? [])) as Json[];
    list.push(...rows);
    if (rows.length < 100) break;
  }
  const simple: Json[] = [];
  const skipped: string[] = [];
  for (const row of list.filter((p) => p['active'] && !String(p['programCode']).startsWith('TESTING-'))) {
    const p = await ok('GET', `/bank-programs/${row['programCode']}`);
    const why: string[] = [];
    if (p['programType'] !== 'income_proof') why.push('no payslip');
    if (!ONLY(p['incomeAssumption'], ['strategy']) || p['incomeAssumption']?.['strategy'] !== 'declared') why.push('income rule');
    if (!ONLY(p['pricing'], ['isVariableRate', 'baseRatePercent', 'rateBasis']) || p['pricing']?.['isVariableRate']) why.push('rate table');
    if (!ONLY(p['tenor'], ['minMonths', 'maxMonths'])) why.push('term table');
    if (!ONLY(p['loanLimits'], ['minAmountEGP', 'maxAmountEGP'])) why.push('loan table');
    if (!ONLY(p['fees'], ['adminFeePercent', 'adminFeeMinEGP', 'adminFeeMaxEGP', 'stampDutyPercent', 'stampDutyEGP', 'lifeInsurancePercent', 'lifeInsuranceMinLoanEGP', 'lifeInsuranceMandatory', 'payoffCashPercent', 'payoffBuyoutPercent', 'latePaymentFeePercent', 'collateralFeeEGP'])) why.push('fee waiver / car cover');
    if (p['eligibility']?.['dbrCapPercentByEmploymentType'] || p['eligibility']?.['skipDbrCheck']) why.push('cap by job');
    if (p['plansSource'] && p['plansSource'] !== 'own') why.push('plans');
    if (p['productIScoreTiers'] || p['incomeAssumption']?.['iScoreTiers']) why.push('own I-Score');
    if (why.length) skipped.push(`${p['programCode']} (${why.join(', ')})`);
    else simple.push(p);
  }

  const money = (v: number) => Math.round(v * 100) / 100;
  for (const p of simple) {
    const fees = (p['fees'] ?? {}) as Json;
    const el = (p['eligibility'] ?? {}) as Json;
    const rate = +p['pricing']['baseRatePercent'];
    const basis = (p['pricing']['rateBasis'] as string | undefined) ?? 'reducing';
    const minM = +p['tenor']['minMonths'], maxM = +p['tenor']['maxMonths'];
    const minA = +(p['loanLimits']['minAmountEGP'] ?? 0), maxA = p['loanLimits']['maxAmountEGP'] != null ? +p['loanLimits']['maxAmountEGP'] : Infinity;
    const feeOf = (c: number): number => {
      let admin = (c * +(fees['adminFeePercent'] ?? 0)) / 100;
      if (fees['adminFeeMinEGP'] != null) admin = Math.max(admin, +fees['adminFeeMinEGP']);
      if (fees['adminFeeMaxEGP'] != null) admin = Math.min(admin, +fees['adminFeeMaxEGP']);
      const stamp = +(fees['stampDutyEGP'] ?? 0) + (c * +(fees['stampDutyPercent'] ?? 0)) / 100;
      const lifeBase = fees['lifeInsuranceMinLoanEGP'] != null ? Math.max(c, +fees['lifeInsuranceMinLoanEGP']) : c;
      const life = fees['lifeInsurancePercent'] != null ? (lifeBase * +fees['lifeInsurancePercent']) / 100 : 0;
      const coll = el['requiresCollateral'] && fees['collateralFeeEGP'] != null ? +fees['collateralFeeEGP'] : 0;
      return money(admin) + money(stamp) + money(life) + money(coll);
    };
    const applicants: { label: string; income: number; request: number; tenor: number }[] = [
      { label: '20k income, 300k, 60m', income: 20000, request: 300000, tenor: 60 },
      { label: '8k income, 1M, 60m', income: 8000, request: 1000000, tenor: 60 },
      { label: '20k income, 300k, 120m', income: 20000, request: 300000, tenor: 120 },
    ];
    // A program for young applicants is tried with a young one.
    const age = el['ageMax'] != null && +el['ageMax'] < 45 ? Math.max(+(el['ageMin'] ?? 21), 25) : 35;
    for (const a of applicants) {
      const L = `C · ${p['programCode']} · ${a.label}${age !== 35 ? ` · age ${age}` : ''}`;
      const extra = p['productCategory'] === 'car' ? { car_price: 3000000, car_down_payment: 1500000, car_model_year: 2025, car_category: 'japanese', what_brand_is_the_car: 'toyota', car_fuel_type: 'petrol_diesel' } : {};
      const r = await simulate({ category: p['productCategory'], age, programNameKey: p['programNameKey'], answers: answers({ monthly_income: a.income, amount_requested: a.request, repayment_period_months: a.tenor, ...extra }) });
      const m = lookup(r, p['programCode']);
      if (!m) { failures.push(`${L} — not listed (${JSON.stringify(r).slice(0, 160)})`); continue; }
      // Term
      const ageCap = el['ageMax'] != null ? (+el['ageMax'] - age) * 12 : Infinity;
      const tenor = Math.min(Math.max(a.tenor, minM), maxM, ageCap);
      // Debt-ratio cap (bands by income when stated)
      const bands = (el['dbrBands'] ?? []) as Json[];
      const cap = bands.length
        ? +((bands.find((b) => b['upToIncomeEGP'] == null || a.income <= +b['upToIncomeEGP']) ?? bands[bands.length - 1])!['capPercent'])
        : +el['dbrCapPercent'];
      const room = (a.income * cap) / 100;
      const inst = (c: number) => instalmentFor(c + feeOf(c), rate, tenor, basis);
      let cash = Math.min(a.request, maxA);
      // The rules the program states (v36.0.0): the applicant is 35 (or 25), 36 months in the
      // job, and can transfer the salary — so only age and the minimum income can fail.
      const ageMin = el['ageMin'] ?? el['minAge'], ageMax = el['ageMax'] ?? el['maxAge'];
      const accepted = (el['acceptedTransferTypes'] ?? el['acceptedSalaryTransferTypes'] ?? []) as string[];
      const ruleFails =
        (ageMin != null && age < +ageMin) || (ageMax != null && age > +ageMax) ||
        a.income < +(el['minMonthlyIncomeEGP'] ?? 0) ||
        36 < +(el['minMonthsInJob'] ?? 0) ||
        (accepted.length > 0 && !accepted.some((t) => ['payroll', 'salary_transfer_letter', 'income_transfer_letter'].includes(t)));
      let refusal: string | null = ruleFails
        ? 'NOT_ELIGIBLE'
        : tenor < minM ? 'AGE_AT_MATURITY' : a.request < minA ? 'REQUESTED_BELOW_PROGRAM_MIN_AMOUNT' : null;
      if (!refusal && inst(cash) > room + 0.005) {
        let lo = 0, hi = cash;
        for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (inst(mid) <= room) lo = mid; else hi = mid; }
        cash = lo;
        if (cash < minA) refusal = 'BELOW_PROGRAM_MIN_AMOUNT';
      }
      const fig = m['figures'] as Json | null;
      if (refusal) { expect(L, !fig && m['figuresUnavailableReason'] === refusal, `expected ${refusal}, got ${fig ? 'figures' : m['figuresUnavailableReason']}`); continue; }
      if (!fig) { failures.push(`${L} — expected figures, got ${m['figuresUnavailableReason']}`); continue; }
      expect(L + ' term', fig['effectiveTenorMonths'] === tenor, `${fig['effectiveTenorMonths']} ≠ ${tenor}`);
      expect(L + ' rate', near(+fig['effectiveRatePercent'], rate, 0.0001), `${fig['effectiveRatePercent']} ≠ ${rate}`);
      expect(L + ' DBR cap', near(+fig['dbrCapPercent'], cap, 0.0001), `${fig['dbrCapPercent']} ≠ ${cap}`);
      expect(L + ' cash', near(+fig['cashToCustomerEGP'], cash, 1), `${fig['cashToCustomerEGP']} ≠ ${cash.toFixed(2)}`);
      expect(L + ' fees', near(+fig['totalFeesEGP'], feeOf(+fig['cashToCustomerEGP']), 0.05), `${fig['totalFeesEGP']} ≠ ${feeOf(+fig['cashToCustomerEGP']).toFixed(2)}`);
      expect(L + ' instalment', near(+fig['monthlyInstallmentEGP'], inst(cash), 1), `${fig['monthlyInstallmentEGP']} ≠ ${inst(cash).toFixed(2)}`);
    }
  }
  console.log(`  ${simple.length} live programs checked to the exact figure · ${skipped.length} priced from tables (left to Part B's checks)`);
}

// ═════════════════════════════════════════════════════════════════════════════════════════════
// PART E — APPLY: a TESTING customer applies; what is frozen must equal what preview showed
// ═════════════════════════════════════════════════════════════════════════════════════════════
const V1 = process.env.ENGINE_CHECK_V1 ?? 'http://localhost:3000/api/v1';
let customerToken = '';
const PRIORITY_OF: Record<string, string> = {
  lowest_monthly_installment: 'lowest_installment',
  lowest_interest_rate: 'lowest_interest',
  fastest_approval: 'fastest_approval',
  least_documentation_required: 'least_paperwork',
};

async function customerSignIn(email: string): Promise<string> {
  const r = (await (
    await fetch(`${V1}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: TESTING_CUSTOMER_PASSWORD }),
    })
  ).json()) as Json;
  const t = r['data']?.['accessToken'] as string | undefined;
  if (!t) throw new Error('customer login failed: ' + JSON.stringify(r).slice(0, 200));
  return t;
}

/** The apply body the app builds from the same answers (`apply_mapping.dart`, condensed). */
function applyBody(cat: string, key: string, ans: Answer[]): Json {
  const num = (c: string) => ans.find((a) => a.questionCode === c)?.numericValue;
  const opt = (c: string) => ans.find((a) => a.questionCode === c)?.optionCode;
  const price = Number(num('car_price') ?? 0), down = Number(num('car_down_payment') ?? 0);
  const amount = num('amount_requested') ?? (price > down ? String(price - down) : '0');
  return {
    loanPurpose: cat,
    requestedAmountEGP: amount,
    ...(num('repayment_period_months') ? { preferredTenorMonths: Number(num('repayment_period_months')) } : {}),
    priority: PRIORITY_OF[opt('priority_factor') ?? ''] ?? 'fastest_approval',
    category: cat,
    programNameKey: key,
    questionnaireAnswers: ans,
    employment: {
      employmentType: 'salaried',
      monthlyNetSalaryEGP: num('monthly_income') ?? '0',
      monthsInJob: Number(num('months_in_current_job') ?? 0),
      salaryTransferType: opt('can_transfer_salary') === 'yes' ? 'salary_transfer_letter' : 'none',
      companyName: 'TESTING',
      companyType: '',
    },
    obligations: { existingMonthlyObligationsEGP: '0', hasCurrentLoan: false, hasPreviousRejection: false },
    assets: {},
  };
}

let applySeq = 0;
async function apply(body: Json, token = customerToken): Promise<Json> {
  const res = await fetch(`${V1}/apply`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'idempotency-key': `testing-engine-${Date.now()}-${applySeq++}`,
    },
    body: JSON.stringify(body),
  });
  return (await res.json()) as Json;
}

/** The offers of an apply response, in the order they were frozen. */
function appliedOffers(r: Json): Json[] {
  const d = r['data'] ?? {};
  return ((d['matchedOffers'] ?? d['offers'] ?? []) as Json[]).slice();
}

/** Preview (simulator) and apply on the same answers: same programs, same order, same money. */
function comparePreviewApply(label: string, sim: Json, app: Json): void {
  const shown = ((sim['data']?.['matches'] ?? []) as Json[]).filter((m) => m['figures']);
  const offers = appliedOffers(app);
  const codes = (xs: Json[]) => xs.map((x) => x['programCode']).join(' > ');
  expect(`${label} · same programs, same order`, codes(shown) === codes(offers), `preview ${codes(shown)} · apply ${codes(offers)}`);
  for (const [i, o] of offers.entries()) {
    const m = shown.find((x) => x['programCode'] === o['programCode']);
    if (!m) continue;
    const f = m['figures'] as Json;
    const L = `${label} · ${o['programCode']}`;
    // Apply names the loan `effectiveLoanAmountEGP` and lists the fees as a breakdown.
    const fees = (o['feesBreakdown'] ?? {}) as Json;
    const feeTotal = ['adminFeeEGP', 'stampDutyEGP', 'lifeInsuranceEGP', 'collateralFeeEGP'].reduce((t, k) => t + (+fees[k] || 0), 0);
    const pick = (k: string) =>
      k === 'offeredAmountEGP' ? o['effectiveLoanAmountEGP'] : k === 'totalFeesEGP' ? feeTotal : (o[k] ?? o['figures']?.[k]);
    expect(L + ' rank', (o['rankIndex'] ?? i) === i, `rankIndex ${o['rankIndex']} at position ${i}`);
    for (const k of ['monthlyInstallmentEGP', 'effectiveRatePercent', 'offeredAmountEGP', 'totalFeesEGP']) {
      const a = pick(k);
      if (a === undefined || f[k] === undefined) continue;
      expect(`${L} ${k}`, near(+a, +f[k], 0.011), `apply ${a} ≠ preview ${f[k]}`);
    }
    const t = pick('effectiveTenorMonths') ?? pick('tenorMonths');
    if (t !== undefined) expect(L + ' term', +t === +f['effectiveTenorMonths'], `apply ${t} ≠ preview ${f['effectiveTenorMonths']}`);
  }
}

async function partE(): Promise<void> {
  console.log('\n══ Part E — apply: a TESTING customer applies; frozen offers = what preview showed ══');
  await ensureTestingCustomers();
  customerToken = await customerSignIn(TESTING_CUSTOMER_EMAIL);
  await loadBounds();

  // E1 — the TESTING name, then every live name × loan type: apply = preview.
  const names = ((await ok('GET', '/enumerations?type=program_name')) as Json[]).filter((n) => n['active']);
  let compared = 0;
  let firstShown = false;
  for (const n of names) {
    for (const cat of (n['categories'] ?? []) as string[]) {
      const qs = await servedQuestions(n['key'], cat);
      const ans = buildAnswers(qs, {}, {});
      const sim = await simulate({ category: cat, age: 35, programNameKey: n['key'], answers: ans });
      const app = await apply(applyBody(cat, n['key'], ans));
      const label = `E · ${cat} · ${n['key']}`;
      if (app['success'] !== true) {
        // No offer at all is a legitimate outcome only when preview showed none either.
        const shown = ((sim['data']?.['matches'] ?? []) as Json[]).filter((m) => m['figures']);
        expect(label, shown.length === 0, `apply failed (${JSON.stringify(app).slice(0, 160)}) while preview showed ${shown.length}`);
        continue;
      }
      if (!firstShown && process.env.ENGINE_CHECK_DEBUG) {
        firstShown = true;
        console.log(JSON.stringify(app, null, 1).slice(0, 2500));
      }
      comparePreviewApply(label, sim, app);
      compared++;
    }
  }
  console.log(`  ${compared} program names applied for and compared with preview`);

  // E2 — frozen: change a TESTING program's rate AFTER applying; the stored offer must not move.
  const base = FIXTURES[0]!;
  const qs = await servedQuestions(NAME_KEY, 'personal');
  const ans = buildAnswers(qs, { monthly_income: 10000, amount_requested: 100000 }, {});
  const applied = await apply(applyBody('personal', NAME_KEY, ans));
  const appId = applied['data']?.['applicationId'] ?? applied['data']?.['id'];
  const before = appliedOffers(applied).find((o) => o['programCode'] === base.code);
  expect('E · frozen · applied', applied['success'] === true && !!before, `apply ${JSON.stringify(applied).slice(0, 160)}`);
  const bankA = ((await ok('GET', '/banks')) as Json[]).find((b) => b['nameEnglish'] === bankNameOf(0))!;
  try {
    await upsertFixture({ ...base, rate: 30 }, bankNameOf(0), bankA['id']);
    const stored = await call('GET', `/applications/${appId}`);
    const offers = ((stored['data']?.['offers'] ?? stored['data']?.['bankOffers'] ?? []) as Json[]);
    const after = offers.find((o) => o['programCode'] === base.code);
    const rateOf = (o: Json | undefined) => +(o?.['effectiveRatePercent'] ?? o?.['figures']?.['effectiveRatePercent'] ?? NaN);
    expect('E · frozen · rate unchanged after the program changed', near(rateOf(after), rateOf(before), 0.0001), `stored ${rateOf(after)} vs applied ${rateOf(before)}`);
    const ranks = offers.map((o) => o['rankIndex']).filter((x) => x !== undefined) as number[];
    expect('E · rankIndex dense 0..n-1', ranks.length === 0 || ranks.every((r, i) => r === i), `ranks ${ranks.join(',')}`);
  } finally {
    await upsertFixture(base, bankNameOf(0), bankA['id']);
  }

  // E3 — hidden: a customer who fails the TESTING rules is offered none of them.
  {
    const low = buildAnswers(qs, { monthly_income: 2500, amount_requested: 100000 }, {});
    const r = await apply(applyBody('personal', NAME_KEY, low));
    const testing = appliedOffers(r).filter((o) => String(o['programCode']).startsWith('TESTING-'));
    expect('E · hidden · income below every minimum → no TESTING offer', testing.length === 0, `got ${testing.map((o) => o['programCode']).join(', ')}`);
    const unavailable = (r['data']?.['unavailablePrograms'] ?? []) as Json[];
    expect('E · hidden · not listed as "unavailable" either', unavailable.every((u) => !String(u['programCode']).startsWith('TESTING-')), JSON.stringify(unavailable).slice(0, 160));
  }

  // E4 — refusals the customer must get, with their code.
  const refuse = async (label: string, body: Json, code: string, token = customerToken) => {
    const r = await apply(body, token);
    expect(`E · refuses · ${label}`, r['success'] === false && r['code'] === code, `expected ${code}, got ${JSON.stringify(r).slice(0, 160)}`);
  };
  const ok1 = applyBody('personal', NAME_KEY, ans);
  await refuse('an incomplete profile', ok1, 'PROFILE_INCOMPLETE', await customerSignIn(TESTING_CUSTOMER_INCOMPLETE_EMAIL));
  await refuse('a required answer missing', { ...ok1, questionnaireAnswers: ans.filter((a) => a.questionCode !== 'amount_requested') }, 'ANSWER_REQUIRED');
  await refuse('an answer that is not one of the options', { ...ok1, questionnaireAnswers: ans.map((a) => (a.questionCode === 'i_score_band' ? { ...a, optionCode: 'not_an_answer' } : a)) }, 'UNKNOWN_OPTION_CODE');
  await refuse('a program name not offered for the loan type', applyBody('mortgage', NOPAY_NAME_KEY, ans), 'PROGRAM_NAME_KEY_NOT_IN_CATEGORY');
}

// ═════════════════════════════════════════════════════════════════════════════════════════════
// ═════════════════════════════════════════════════════════════════════════════════════════════
// PART H — the Loan Engine on every loan type and income basis: each of its seven figures and a
// condition written through its own endpoints, read back by the quote; the car-card guard; and
// every live program readable from every question.
// ═════════════════════════════════════════════════════════════════════════════════════════════
const LE_FIXTURES: Fixture[] = [
  { code: 'TESTING-LE-PERSONAL', friendly: 'TESTING LE Personal', rate: 24, basis: 'reducing', minMonths: 12, maxMonths: 60, minAmount: 10000, maxAmount: 1000000, dbrCap: 50, adminFeePct: 0, docs: DOCS },
  { code: 'TESTING-LE-MORTGAGE', friendly: 'TESTING LE Mortgage', category: 'mortgage', rate: 15, basis: 'reducing', minMonths: 60, maxMonths: 240, minAmount: 100000, maxAmount: 10000000, dbrCap: 50, adminFeePct: 0, docs: DOCS },
  { code: 'TESTING-LE-BUSINESS', friendly: 'TESTING LE Business', category: 'business', rate: 21, basis: 'reducing', minMonths: 12, maxMonths: 36, minAmount: 50000, maxAmount: 3000000, dbrCap: 50, adminFeePct: 0, docs: DOCS },
  { code: 'TESTING-LE-CAR', friendly: 'TESTING LE Car', category: 'car', rate: 18, basis: 'reducing', minMonths: 12, maxMonths: 60, minAmount: 10000, maxAmount: 5000000, dbrCap: 50, ltvPercent: 80, adminFeePct: 0, docs: DOCS },
  { code: 'TESTING-LE-NOPAY', friendly: 'TESTING LE No Payslip', category: 'personal', nameKey: NOPAY_NAME_KEY, programType: 'income_surrogate',
    incomeAssumption: { wayId: 'primary', amounts: 'own', strategy: 'steps', stepParams: { primary: { scalar: { unit: 'percent', value: '40' } } } },
    rate: 20, basis: 'reducing', minMonths: 12, maxMonths: 60, minAmount: 10000, maxAmount: 2000000, dbrCap: 50, adminFeePct: 0, docs: DOCS.slice(0, 1) },
];

async function partH(): Promise<void> {
  console.log('\n══ Part H — the Loan Engine on every loan type and income basis, the card guard, every program ══');
  const banks = (await ok('GET', '/banks')) as Json[];
  const bank = banks.find((b) => b['nameEnglish'] === bankNameOf(5)) ?? await ok('POST', '/banks', {
    nameEnglish: bankNameOf(5), nameArabic: 'بنك TESTING 6', isActive: true, isFeatured: false,
    notes: 'TESTING fixture for check:engine — not a real bank.' });
  for (const f of LE_FIXTURES) await upsertFixture(f, bankNameOf(5), bank['id']);

  const HOME = 'home_ownership';
  const version = async (code: string): Promise<number> => (await ok('GET', `/bank-programs/${code}`))['version'] as number;
  const rule = async (code: string, question: string, effect: string, rows: Json[], onNoMatch?: string) =>
    ok('PUT', `/loan-engine/questions/${question}/programs/${code}/effects/${effect}`, {
      expectedVersion: await version(code), ...(onNoMatch ? { onNoMatch } : {}), rows });
  const conditions = async (code: string, list: Json[]) =>
    ok('PUT', `/loan-engine/programs/${code}/conditions`, { expectedVersion: await version(code), conditions: list });
  // A run that died half-way leaves its conditions behind (the fixture save does not carry them).
  for (const f of LE_FIXTURES) await conditions(f.code, []);
  const quote = async (cat: string, key: string, code: string, over: Record<string, string | number | string[] | undefined>) =>
    lookup(await simulate({ category: cat, age: 35, programNameKey: key, answers: answers(over) }), code);
  const fig = (m: Json | undefined): Json | null => (m?.['figures'] as Json | null | undefined) ?? null;
  const owns = (v: string) => ({ [HOME]: v });

  // 1. Personal · payslip — a RATE by an answer, then a CONDITION.
  await rule('TESTING-LE-PERSONAL', HOME, 'rate', [{ criterion: { option: 'owned_by_me' }, value: '15' }], 'useFallback');
  const pOwn = fig(await quote('personal', NAME_KEY, 'TESTING-LE-PERSONAL', { monthly_income: 50000, ...owns('owned_by_me') }));
  const pRent = fig(await quote('personal', NAME_KEY, 'TESTING-LE-PERSONAL', { monthly_income: 50000, ...owns('rented_or_other') }));
  expect('H · personal payslip · rate rule: owner 15%', pOwn !== null && near(+pOwn['effectiveRatePercent'], 15, 0.0001), `rate ${pOwn?.['effectiveRatePercent']}`);
  expect('H · personal payslip · rate rule: no row → program 24%', pRent !== null && near(+pRent['effectiveRatePercent'], 24, 0.0001), `rate ${pRent?.['effectiveRatePercent']}`);
  await conditions('TESTING-LE-PERSONAL', [{ id: 'home', reasonCode: 'GATE_NOT_MET',
    anyOf: ['owned_by_me', 'owned_by_relative'].map((o) => ({ questionCode: HOME, criterion: { option: o } })) }]);
  const pRefused = await quote('personal', NAME_KEY, 'TESTING-LE-PERSONAL', { monthly_income: 50000, ...owns('rented_or_other') });
  expect('H · personal payslip · condition refuses a renter', fig(pRefused) === null && pRefused?.['figuresUnavailableReason'] === 'PRODUCT_RULE_GATE_FAILED', `got ${pRefused?.['figuresUnavailableReason']}`);
  const pRelative = fig(await quote('personal', NAME_KEY, 'TESTING-LE-PERSONAL', { monthly_income: 50000, ...owns('owned_by_relative') }));
  expect('H · personal payslip · condition lets a relative-owner through', pRelative !== null, 'refused');

  // 2. Mortgage · payslip — a MAX LOAN by a number answer, and a SHORTEST TERM by an answer.
  await rule('TESTING-LE-MORTGAGE', 'total_savings', 'cap', [{ criterion: { op: 'gte', a: '500000' }, value: '2000000' }], 'useProgramMax');
  const mBig = { monthly_income: 500000, amount_requested: 3000000, repayment_period_months: 240 };
  const mCapped = fig(await quote('mortgage', NAME_KEY, 'TESTING-LE-MORTGAGE', { ...mBig, total_savings: 600000 }));
  const mFree = fig(await quote('mortgage', NAME_KEY, 'TESTING-LE-MORTGAGE', { ...mBig, total_savings: 100000 }));
  expect('H · mortgage payslip · max loan rule: savings ≥ 500,000 → 2,000,000', mCapped !== null && near(+mCapped['offeredAmountEGP'], 2000000, 1), `loan ${mCapped?.['offeredAmountEGP']}`);
  expect('H · mortgage payslip · max loan rule: no row → the request', mFree !== null && near(+mFree['offeredAmountEGP'], 3000000, 1), `loan ${mFree?.['offeredAmountEGP']}`);
  await rule('TESTING-LE-MORTGAGE', HOME, 'min_term', [{ criterion: { option: 'rented_or_other' }, value: '120' }], 'useFallback');
  const mShort = fig(await quote('mortgage', NAME_KEY, 'TESTING-LE-MORTGAGE', { monthly_income: 500000, amount_requested: 1000000, repayment_period_months: 60, ...owns('rented_or_other') }));
  expect('H · mortgage payslip · shortest term rule: renter asks 60 → 120', mShort?.['effectiveTenorMonths'] === 120, `term ${mShort?.['effectiveTenorMonths']}`);

  // 3. Business · payslip — a LONGEST TERM by an answer.
  await rule('TESTING-LE-BUSINESS', HOME, 'max_term', [{ criterion: { option: 'owned_by_me' }, value: '24' }], 'useFallback');
  const bOwn = fig(await quote('business', NAME_KEY, 'TESTING-LE-BUSINESS', { monthly_income: 100000, amount_requested: 500000, repayment_period_months: 36, ...owns('owned_by_me') }));
  const bRent = fig(await quote('business', NAME_KEY, 'TESTING-LE-BUSINESS', { monthly_income: 100000, amount_requested: 500000, repayment_period_months: 36, ...owns('rented_or_other') }));
  expect('H · business payslip · longest term rule: owner 36 → 24', bOwn?.['effectiveTenorMonths'] === 24, `term ${bOwn?.['effectiveTenorMonths']}`);
  expect('H · business payslip · longest term rule: no row → 36', bRent?.['effectiveTenorMonths'] === 36, `term ${bRent?.['effectiveTenorMonths']}`);

  // 4. Car · payslip (no card) — a FINANCED SHARE and a SMALLEST LOAN by an answer.
  const carAns = (more: Record<string, string | number>) => ({ monthly_income: 100000, car_price: 1000000, car_down_payment: 100000,
    amount_requested: 900000, car_model_year: new Date().getFullYear() - 1, car_category: 'japanese', what_brand_is_the_car: 'toyota',
    car_fuel_type: 'petrol_diesel', ...more });
  await rule('TESTING-LE-CAR', HOME, 'financed_share', [{ criterion: { option: 'owned_by_me' }, value: '90' }], 'useFallback');
  const cOwn = fig(await quote('car', NAME_KEY, 'TESTING-LE-CAR', carAns(owns('owned_by_me'))));
  const cRent = fig(await quote('car', NAME_KEY, 'TESTING-LE-CAR', carAns(owns('rented_or_other'))));
  expect('H · car payslip · financed share rule: owner 90% → 900,000', cOwn !== null && near(+cOwn['offeredAmountEGP'], 900000, 1), `loan ${cOwn?.['offeredAmountEGP']}`);
  expect('H · car payslip · financed share rule: no row → the program 80%', cRent !== null && near(+cRent['offeredAmountEGP'], 800000, 1), `loan ${cRent?.['offeredAmountEGP']}`);
  await rule('TESTING-LE-CAR', HOME, 'min_amount', [{ criterion: { option: 'rented_or_other' }, value: '850000' }], 'useFallback');
  const cBelow = await quote('car', NAME_KEY, 'TESTING-LE-CAR', carAns(owns('rented_or_other')));
  expect('H · car payslip · smallest loan rule: renter capped at 800,000 < 850,000 → no offer', fig(cBelow) === null, `got ${fig(cBelow)?.['offeredAmountEGP']}`);
  const cOwnStill = fig(await quote('car', NAME_KEY, 'TESTING-LE-CAR', carAns(owns('owned_by_me'))));
  expect('H · car payslip · smallest loan rule: owner unaffected', cOwnStill !== null, 'refused');

  // 5. Personal · no payslip — a RATE and EXTRA INCOME (rent counted at 50%).
  const np = { monthly_income: undefined, current_loans: ['credit_cards'], credit_card_total_limit: 100000, amount_requested: 2000000 };
  const npBefore = fig(await quote('personal', NOPAY_NAME_KEY, 'TESTING-LE-NOPAY', { ...np, rental_income_monthly: 40000 }));
  await rule('TESTING-LE-NOPAY', HOME, 'rate', [{ criterion: { option: 'owned_by_me' }, value: '12' }], 'useFallback');
  const npRate = fig(await quote('personal', NOPAY_NAME_KEY, 'TESTING-LE-NOPAY', { ...np, ...owns('owned_by_me') }));
  expect('H · personal no payslip · rate rule: owner 12%', npRate !== null && near(+npRate['effectiveRatePercent'], 12, 0.0001), `rate ${npRate?.['effectiveRatePercent']}`);
  await rule('TESTING-LE-NOPAY', 'rental_income_monthly', 'extra_income', [{ criterion: null, value: '50' }]);
  const npAfter = fig(await quote('personal', NOPAY_NAME_KEY, 'TESTING-LE-NOPAY', { ...np, rental_income_monthly: 40000 }));
  expect('H · personal no payslip · extra income rule: rent at 50% lends more',
    npBefore !== null && npAfter !== null && +npAfter['offeredAmountEGP'] > +npBefore['offeredAmountEGP'] + 1,
    `before ${npBefore?.['offeredAmountEGP']} · after ${npAfter?.['offeredAmountEGP']}`);

  // 6. Car · no payslip (the down-payment method) — a SHORTEST TERM by an answer; put back after.
  const dp = { monthly_income: undefined, car_price: 1000000, car_down_payment: 300000, amount_requested: 700000, repayment_period_months: 12,
    car_model_year: new Date().getFullYear() - 1, car_category: 'japanese', what_brand_is_the_car: 'toyota', car_fuel_type: 'petrol_diesel' };
  await rule('TESTING-AUTO-DP', HOME, 'min_term', [{ criterion: { option: 'rented_or_other' }, value: '24' }], 'useFallback');
  const dpRent = fig(await quote('car', AUTO_NAME_KEY, 'TESTING-AUTO-DP', { ...dp, ...owns('rented_or_other') }));
  expect('H · car no payslip · shortest term rule: renter asks 12 → 24', dpRent?.['effectiveTenorMonths'] === 24, `term ${dpRent?.['effectiveTenorMonths']}`);
  await rule('TESTING-AUTO-DP', HOME, 'min_term', []);

  // 7. A car program priced on the card: rate and longest term are the card's; the rest is open.
  const viewOf = async (question: string) => (await ok('GET', `/loan-engine/questions/${question}`)) as Json;
  const cardRow = ((await viewOf(HOME))['programs'] as Json[]).find((r) => r['programCode'] === 'TESTING-CAR-PRICING');
  const eff = (cardRow?.['effects'] ?? {}) as Record<string, Json>;
  for (const e of ['rate', 'max_term']) {
    expect(`H · card program · ${e} is set on the card`, eff[e]?.['editable'] === false && eff[e]?.['readOnlyReason'] === 'car_card', JSON.stringify(eff[e] ?? null));
  }
  const refused = await call('PUT', `/loan-engine/questions/${HOME}/programs/TESTING-CAR-PRICING/effects/max_term`, {
    expectedVersion: await version('TESTING-CAR-PRICING'), onNoMatch: 'useFallback', rows: [{ criterion: { option: 'owned_by_me' }, value: '24' }] });
  expect('H · card program · a longest-term rule is refused', refused['success'] === false && refused['code'] === 'LOAN_ENGINE_RULE_INVALID', JSON.stringify(refused).slice(0, 160));
  expect('H · card program · financed share stays editable', eff['financed_share']?.['editable'] === true, JSON.stringify(eff['financed_share'] ?? null));
  await rule('TESTING-CAR-PRICING', HOME, 'financed_share', [{ criterion: { option: 'owned_by_me' }, value: '50' }], 'useFallback');
  const cardShare = fig(await quote('car', NAME_KEY, 'TESTING-CAR-PRICING', { monthly_income: 200000, car_price: 1000000, car_down_payment: 250000,
    amount_requested: 750000, repayment_period_months: 60, car_model_year: new Date().getFullYear() - 1, car_category: 'japanese',
    what_brand_is_the_car: 'toyota', car_fuel_type: 'petrol_diesel', ...owns('owned_by_me') }));
  expect('H · card program · financed share rule applies with the card rate', cardShare !== null && near(+cardShare['offeredAmountEGP'], 500000, 1) && near(+cardShare['effectiveRatePercent'], 18, 0.0001),
    `loan ${cardShare?.['offeredAmountEGP']} · rate ${cardShare?.['effectiveRatePercent']}`);
  await rule('TESTING-CAR-PRICING', HOME, 'financed_share', []);

  // 8. Every program the platform holds, from every question the Loan Engine lists: present, and
  //    each figure either editable or read-only with a reason — never missing, never an error.
  const listed = (await ok('GET', '/bank-programs?pageSize=100')) as Json[];
  const rules = (await ok('GET', '/loan-engine/rules')) as Json;
  const inRules = new Set(((rules['programs'] ?? []) as Json[]).map((r) => r['programCode']));
  const missing = listed.filter((p) => !inRules.has(p['programCode'])).map((p) => p['programCode']);
  expect(`H · every program (${listed.length}) is on the Loan Engine`, missing.length === 0, `missing ${missing.join(', ')}`);
  const questions = (await ok('GET', '/loan-engine/questions')) as Json[];
  let views = 0;
  const broken: string[] = [];
  for (const q of questions) {
    const view = await call('GET', `/loan-engine/questions/${q['questionCode']}`);
    if (view['success'] !== true) { broken.push(`${q['questionCode']}: ${view['code']}`); continue; }
    // A question not linked to a figure yet is read-only as a whole ("Link it to a figure").
    const linked = view['data']['factKey'] !== null && view['data']['factKey'] !== undefined;
    for (const row of (view['data']['programs'] ?? []) as Json[]) {
      for (const [effect, state] of Object.entries((row['effects'] ?? {}) as Record<string, Json>)) {
        views += 1;
        const bad = !linked
          ? state['editable'] !== false
          : typeof state['editable'] !== 'boolean' || (state['editable'] === false && typeof state['readOnlyReason'] !== 'string');
        if (bad) {
          broken.push(`${q['questionCode']} · ${row['programCode']} · ${effect}`);
        }
      }
    }
  }
  expect(`H · ${questions.length} questions × every program: ${views} figure states readable`, broken.length === 0 && views > 0, broken.slice(0, 5).join('; '));
  const byType = new Map<string, number>();
  for (const p of listed) byType.set(`${p['productCategory']}/${p['programType']}`, (byType.get(`${p['productCategory']}/${p['programType']}`) ?? 0) + 1);
  console.log(`  programs by loan type / income: ${[...byType.entries()].map(([k, n]) => `${k} ${n}`).join(' · ')}`);
}

// ═════════════════════════════════════════════════════════════════════════════════════════════
// PART I — new or used, the same way for every car loan (v37.1.0): the question decides the
// next one, a program financing one kind is hidden from a customer who said the other, and a
// bank may keep a new and a used program under one name.
// ═════════════════════════════════════════════════════════════════════════════════════════════
const NU_FIXTURES: Fixture[] = [
  { code: 'TESTING-NU-NEW', friendly: 'TESTING New Cars', category: 'car', carCondition: 'new', rate: 18, basis: 'reducing', minMonths: 12, maxMonths: 60, minAmount: 10000, maxAmount: 5000000, dbrCap: 60, adminFeePct: 0, docs: DOCS },
  { code: 'TESTING-NU-USED', friendly: 'TESTING Used Cars', category: 'car', carCondition: 'used', rate: 20, basis: 'reducing', minMonths: 12, maxMonths: 60, minAmount: 10000, maxAmount: 5000000, dbrCap: 60, adminFeePct: 0, docs: DOCS },
];

async function partI(): Promise<void> {
  console.log('\n══ Part I — new or used for every car loan: the question, the hiding, one name for both ══');
  const banks = (await ok('GET', '/banks')) as Json[];
  const bank = banks.find((b) => b['nameEnglish'] === bankNameOf(6)) ?? await ok('POST', '/banks', {
    nameEnglish: bankNameOf(6), nameArabic: 'بنك TESTING 7', isActive: true, isFeatured: false,
    notes: 'TESTING fixture for check:engine — not a real bank.' });
  // Two programs of one bank under ONE name — allowed because one finances new, the other used.
  for (const f of NU_FIXTURES) await upsertFixture(f, bankNameOf(6), bank['id']);

  // The question and what it opens, on a payslip and a no-payslip car name alike.
  for (const key of [NAME_KEY, AUTO_NAME_KEY]) {
    const qs = await servedQuestions(key, 'car');
    const codes = qs.map((q) => q['code'] as string);
    const at = (c: string) => codes.indexOf(c);
    expect(`I · ${key} asks "new or used" before the category`, at('car_condition') !== -1 && at('car_condition') < at('car_category'), codes.join(','));
    const gate = (c: string) => JSON.stringify(qs.find((q) => q['code'] === c)?.['enabledWhen'] ?? null);
    // v37.2.0: every car is asked the fuel, new or used.
    expect(`I · ${key} · fuel asked of every car`, codes.includes('car_fuel_type') && gate('car_fuel_type') === 'null', gate('car_fuel_type'));
    expect(`I · ${key} · model year only for a used car`, gate('car_model_year').includes('"car_condition"') && gate('car_model_year').includes('"used"'), gate('car_model_year'));
  }

  // The answer codes the gate reads are locked: an operator cannot add a third answer to it.
  const condId = await (async () => {
    const tree = JSON.stringify(await ok('GET', '/questionnaire/tree'));
    return new RegExp(`"id":"([^"]+)"[^{}]*"code":"car_condition"`).exec(tree)?.[1]
      ?? new RegExp(`"code":"car_condition"[^{}]*"id":"([^"]+)"`).exec(tree)?.[1];
  })();
  const added = condId ? await call('POST', `/questionnaire/questions/${condId}/options`, { labelEn: 'Certified used', labelAr: 'مستعملة معتمدة' }) : { success: true };
  expect('I · "new or used" is locked: a third answer is refused', added['success'] === false, JSON.stringify(added).slice(0, 160));
  if (added['success'] === true && condId) {
    const id = (added['data'] as Json)['id'];
    await call('DELETE', `/questionnaire/options/${id}`);
  }
  // On every car name the question comes before what it opens.
  for (const key of [NAME_KEY, AUTO_NAME_KEY]) {
    const codes = (await servedQuestions(key, 'car')).map((q) => q['code'] as string);
    expect(`I · ${key} · "new or used" before the model year and the fuel`,
      codes.indexOf('car_condition') < codes.indexOf('car_model_year') && codes.indexOf('car_condition') < codes.indexOf('car_fuel_type'), codes.join(','));
  }

  const year = new Date().getFullYear();
  const car = (more: Record<string, string | number | undefined>) => ({ monthly_income: 100000, car_price: 1000000, car_down_payment: 300000,
    amount_requested: 700000, car_category: 'japanese', what_brand_is_the_car: 'toyota', ...more });
  const run = async (key: string, over: Record<string, string | number | undefined>) =>
    simulate({ category: 'car', age: 35, programNameKey: key, answers: answers(car(over)) });
  const state = (r: Json, code: string): string => {
    const m = lookup(r, code);
    if (!m) return 'missing';
    if (m['figures']) return 'shown';
    const h = ((r['data']?.['hidden'] ?? []) as Json[]).find((x) => x['programCode'] === code);
    return `hidden:${(h?.['failedRules'] as string[] | undefined)?.join('+') ?? m['figuresUnavailableReason']}`;
  };
  const used = await run(NAME_KEY, { car_condition: 'used', car_model_year: year - 3 });
  expect('I · "used" → the used-car program is shown', state(used, 'TESTING-NU-USED') === 'shown', state(used, 'TESTING-NU-USED'));
  expect('I · "used" → the new-car program is hidden (car_condition)', state(used, 'TESTING-NU-NEW') === 'hidden:car_condition', state(used, 'TESTING-NU-NEW'));
  const fresh = await run(NAME_KEY, { car_condition: 'new', car_fuel_type: 'petrol_diesel' });
  expect('I · "new" → the new-car program is shown', state(fresh, 'TESTING-NU-NEW') === 'shown', state(fresh, 'TESTING-NU-NEW'));
  expect('I · "new" → the used-car program is hidden (car_condition)', state(fresh, 'TESTING-NU-USED') === 'hidden:car_condition', state(fresh, 'TESTING-NU-USED'));
  const blank = await run(NAME_KEY, {});
  expect('I · not answered yet → neither is hidden for it', !state(blank, 'TESTING-NU-NEW').includes('car_condition') && !state(blank, 'TESTING-NU-USED').includes('car_condition'),
    `${state(blank, 'TESTING-NU-NEW')} · ${state(blank, 'TESTING-NU-USED')}`);
  // A no-payslip program that finances both (the seeded "any") is shown either way.
  const dp = { monthly_income: undefined };
  const anyUsed = await run(AUTO_NAME_KEY, { ...dp, car_condition: 'used', car_model_year: year - 3 });
  const anyNew = await run(AUTO_NAME_KEY, { ...dp, car_condition: 'new', car_fuel_type: 'petrol_diesel' });
  expect('I · no-payslip "both" program shown for a used car', state(anyUsed, 'TESTING-AUTO-DP') === 'shown', state(anyUsed, 'TESTING-AUTO-DP'));
  expect('I · no-payslip "both" program shown for a new car', state(anyNew, 'TESTING-AUTO-DP') === 'shown', state(anyNew, 'TESTING-AUTO-DP'));
  const dpRow = await ok('GET', '/bank-programs/TESTING-AUTO-DP');
  expect('I · a car program that states nothing finances both', dpRow['carCondition'] === 'any', String(dpRow['carCondition']));

  // The name rule: a third program at the bank under that name is refused unless it is the
  // other kind — here both kinds are taken, so "any", "new" and "used" are all refused.
  const template = NU_FIXTURES[0]!;
  for (const kind of ['any', 'new', 'used'] as const) {
    const code = `TESTING-NU-EXTRA-${kind.toUpperCase()}`;
    const before = await call('GET', `/bank-programs/${code}`);
    if (before['success'] === true) {
      await fetch(`${API}/bank-programs/${code}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}`, 'x-confirm-program-code': code } });
    }
    await upsertFixture({ ...template, code, friendly: `TESTING extra ${kind}`, carCondition: kind }, bankNameOf(6), bank['id']).then(
      () => failures.push(`I · a third "${kind}" program under the same name is refused — it was saved`),
      (e: unknown) => expect(`I · a third "${kind}" program under the same name is refused`, String(e).includes('BANK_PROGRAM_NAME_TAKEN'), String(e).slice(0, 160)),
    );
  }
}

async function partG(): Promise<void> {
  console.log('\n══ Part G — the car pricing card: bands, 0%, brand + fuel > brand > category + fuel > fuel > category, interest-free, oldest car ══');
  // Its own TESTING bank: one program per name and loan type per bank.
  const banks = (await ok('GET', '/banks')) as Json[];
  const bank = banks.find((b) => b['nameEnglish'] === bankNameOf(4)) ?? await ok('POST', '/banks', {
    nameEnglish: bankNameOf(4), nameArabic: 'بنك TESTING 5', isActive: true, isFeatured: false,
    notes: 'TESTING fixture for check:engine — not a real bank.' });
  const fx = AUTO_FIXTURES.find((f) => f.code === 'TESTING-CAR-PRICING')!;
  await upsertFixture(fx, bankNameOf(4), bank['id']);
  const year = new Date().getFullYear();
  const car = (downPct: number, brand: string, category: string, more: Record<string, string | number | undefined> = {}) => ({
    monthly_income: 200000, car_price: 1000000, car_down_payment: downPct * 10000, amount_requested: 1000000 - downPct * 10000,
    repayment_period_months: 60, car_model_year: year - 1, car_category: category, what_brand_is_the_car: brand,
    car_fuel_type: 'petrol_diesel', ...more });
  const cases: Array<{ label: string; over: Record<string, string | number | undefined>; rate?: number; term?: number; free?: boolean; refused?: string }> = [
    { label: '15% Toyota → the 10–20 row', over: car(15, 'toyota', 'japanese'), rate: 20 },
    { label: '20% Toyota → on the edge, the upper row', over: car(20, 'toyota', 'japanese'), rate: 18 },
    { label: '25% BMW asks 96 → brand rate, European term', over: car(25, 'bmw', 'european', { repayment_period_months: 96 }), rate: 9, term: 84 },
    { label: '25% BYD electric asks 96 → electric beats Chinese', over: car(25, 'byd', 'chinese', { car_fuel_type: 'electric', repayment_period_months: 96 }), rate: 12, term: 60 },
    { label: '25% BYD gas asks 96 → the Chinese term', over: car(25, 'byd', 'chinese', { repayment_period_months: 96 }), rate: 18, term: 72 },
    { label: '25% BYD, fuel unanswered → the Chinese term', over: car(25, 'byd', 'chinese', { car_fuel_type: undefined, repayment_period_months: 96 }), term: 72 },
    { label: '25% VW electric → European + electric beats electric', over: car(25, 'volkswagen', 'european', { car_fuel_type: 'electric' }), rate: 7 },
    { label: '25% BMW electric asks 96 → BMW + electric beats BMW, electric term', over: car(25, 'bmw', 'european', { car_fuel_type: 'electric', repayment_period_months: 96 }), rate: 5, term: 60 },
    { label: '85% Toyota → the 0% band', over: car(85, 'toyota', 'japanese'), rate: 0, term: 60, free: true },
    { label: '85% BMW → the brand beats the 0% row', over: car(85, 'bmw', 'european'), rate: 9 },
    { label: '25% Toyota used, electric → electric rate', over: car(25, 'toyota', 'japanese', { car_condition: 'used', car_fuel_type: 'electric' }), rate: 12 },
    { label: '60% Toyota over 24 months → interest-free', over: car(60, 'toyota', 'japanese', { repayment_period_months: 24 }), rate: 0, term: 24, free: true },
    { label: '60% Toyota over 30 months (free years 2) → the row rate', over: car(60, 'toyota', 'japanese', { repayment_period_months: 30 }), rate: 15, term: 30 },
    { label: 'Chinese car 4 years old → too old', over: car(25, 'byd', 'chinese', { car_model_year: year - 4 }), refused: 'VEHICLE_NOT_ELIGIBLE' },
    { label: 'Chinese car 3 years old → quotes', over: car(25, 'byd', 'chinese', { car_model_year: year - 3 }), rate: 18 },
  ];
  for (const c of cases) {
    const run = await simulate({ category: 'car', age: 35, programNameKey: NAME_KEY, answers: answers(c.over) });
    const m = lookup(run, fx.code);
    const label = `G · ${c.label}`;
    if (!m) { failures.push(`${label} — program missing ${run['success'] === true ? '' : JSON.stringify(run)}`); continue; }
    const fig = m['figures'] as Json | null;
    if (c.refused) {
      expect(label, fig === null && m['figuresUnavailableReason'] === c.refused, `expected ${c.refused}, got ${fig ? 'figures' : m['figuresUnavailableReason']}`);
      continue;
    }
    if (!fig) { failures.push(`${label} — expected figures, got ${m['figuresUnavailableReason']}`); continue; }
    if (c.rate !== undefined) expect(label + ' rate', near(+fig['effectiveRatePercent'], c.rate, 0.0001), `rate ${fig['effectiveRatePercent']} ≠ ${c.rate}`);
    if (c.term !== undefined) expect(label + ' term', fig['effectiveTenorMonths'] === c.term, `term ${fig['effectiveTenorMonths']} ≠ ${c.term}`);
    if (c.free) {
      const instalment = +fig['offeredAmountEGP'] / (fig['effectiveTenorMonths'] as number);
      expect(label + ' instalment', near(+fig['monthlyInstallmentEGP'], instalment, 0.01), `instalment ${fig['monthlyInstallmentEGP']} ≠ ${instalment.toFixed(2)}`);
    }
  }
}

async function partJ(): Promise<void> {
  console.log('\n══ Part J — the oldest car a no-payslip used-car program finances: by category, a brand above it, the row for the rest ══');
  const banks = (await ok('GET', '/banks')) as Json[];
  const bank = banks.find((b) => b['nameEnglish'] === bankNameOf(7)) ?? await ok('POST', '/banks', {
    nameEnglish: bankNameOf(7), nameArabic: 'بنك TESTING 8', isActive: true, isFeatured: false,
    notes: 'TESTING fixture for check:engine — not a real bank.' });
  const fx = AUTO_FIXTURES.find((f) => f.code === 'TESTING-AUTO-OLDEST')!;
  await upsertFixture(fx, bankNameOf(7), bank['id']);

  // A used car's model year is asked, and required, on the no-payslip car name.
  const year = (await servedQuestions(AUTO_NAME_KEY, 'car')).find((q) => q['code'] === 'car_model_year');
  expect('J · the no-payslip car name asks the model year of a used car, required',
    year?.['isRequired'] === true && JSON.stringify(year?.['enabledWhen'] ?? null).includes('"used"'), JSON.stringify(year ?? null));

  const now = new Date().getFullYear();
  // 50% down on 1,000,000: income = 500,000 / 3.6, well inside the debt cap at 12%.
  const car = (brand: string, category: string, age: number | undefined, more: Record<string, string | number | undefined> = {}) => ({
    monthly_income: undefined, car_price: 1000000, car_down_payment: 500000, amount_requested: 500000, repayment_period_months: 48,
    car_condition: 'used', car_category: category, what_brand_is_the_car: brand, car_fuel_type: 'petrol_diesel',
    car_model_year: age === undefined ? undefined : now - age, ...more });
  const state = async (over: Record<string, string | number | undefined>): Promise<string> => {
    const r = await simulate({ category: 'car', age: 35, programNameKey: AUTO_NAME_KEY, answers: answers(over) });
    const shown = ((r['data']?.['matches'] ?? []) as Json[]).find((m) => m['programCode'] === fx.code);
    if (shown) return shown['figures'] ? 'shown' : `listed without figures:${shown['figuresUnavailableReason']}`;
    const h = ((r['data']?.['hidden'] ?? []) as Json[]).find((m) => m['programCode'] === fx.code);
    if (!h) return run(r);
    return `hidden:${(h['failedRules'] as string[] | undefined)?.join('+') || h['reason']}`;
  };
  const run = (r: Json): string => (r['success'] === true ? 'missing' : JSON.stringify(r).slice(0, 160));
  const TOO_OLD = 'hidden:VEHICLE_NOT_ELIGIBLE';
  const cases: Array<{ label: string; over: Record<string, string | number | undefined>; want: string }> = [
    { label: 'Chinese (BYD) 5 years old → financed', over: car('byd', 'chinese', 5), want: 'shown' },
    { label: 'Chinese (BYD) 6 years old → too old, hidden', over: car('byd', 'chinese', 6), want: TOO_OLD },
    { label: 'Japanese (Toyota) 7 years old → financed', over: car('toyota', 'japanese', 7), want: 'shown' },
    { label: 'Japanese (Toyota) 8 years old → too old', over: car('toyota', 'japanese', 8), want: TOO_OLD },
    { label: 'European (BMW) 10 years old → financed', over: car('bmw', 'european', 10), want: 'shown' },
    { label: 'European (BMW) 11 years old → too old', over: car('bmw', 'european', 11), want: TOO_OLD },
    { label: 'Mercedes-Benz 12 years old → its own line beats European', over: car('mercedes_benz', 'european', 12), want: 'shown' },
    { label: 'Mercedes-Benz 13 years old → too old', over: car('mercedes_benz', 'european', 13), want: TOO_OLD },
    { label: 'Korean (Hyundai), no line → the row: 8 years financed', over: car('hyundai', 'korean', 8), want: 'shown' },
    { label: 'Korean (Hyundai) 9 years old → too old by the row', over: car('hyundai', 'korean', 9), want: TOO_OLD },
    { label: 'next year\'s model → age 0, financed', over: car('byd', 'chinese', -1), want: 'shown' },
    { label: 'an electric Chinese car 6 years old → too old all the same', over: car('byd', 'chinese', 6, { car_fuel_type: 'electric' }), want: TOO_OLD },
    { label: 'a new car → not this program (it finances used cars)', over: car('byd', 'chinese', undefined, { car_condition: 'new' }), want: 'hidden:car_condition' },
  ];
  for (const c of cases) {
    const got = await state(c.over);
    expect(`J · ${c.label}`, got === c.want, `expected ${c.want}, got ${got}`);
  }

  // The admin changes the Chinese limit to 6 years: the same car follows at once.
  const grids = (fx.extra as Json)['tenor']['maxVehicleAgeYearsByFact'] as Json;
  const changed: Fixture = { ...fx, extra: { ...(fx.extra as Json), tenor: { maxVehicleAgeYearsByFact: { ...grids,
    cells: (grids['cells'] as Json[]).map((c) => (c['keys'][3]?.['key'] === 'chinese' ? { ...c, value: '6' } : c)) } } } };
  try {
    await upsertFixture(changed, bankNameOf(7), bank['id']);
    expect('J · Chinese limit changed to 6 → the 6-year-old BYD is financed', (await state(car('byd', 'chinese', 6))) === 'shown', await state(car('byd', 'chinese', 6)));
    expect('J · … and a 7-year-old one is not', (await state(car('byd', 'chinese', 7))) === TOO_OLD, await state(car('byd', 'chinese', 7)));
  } finally {
    await upsertFixture(fx, bankNameOf(7), bank['id']);
  }
}

async function main(): Promise<void> {
  await signIn();
  try {
    await partA();
    await partD();
    await partF();
    await partG();
    await partH();
    await partI();
    await partJ();
    await partE();
  } finally {
    if (!KEEP) {
      await removeTestingCustomers().catch((e) => console.error('could not remove the TESTING customers:', e));
      await removeFixtures().catch((e) => console.error('could not remove the TESTING fixtures:', e));
    }
  }
  await partB();
  await partC();
  console.log(`\n${passed} checks passed · ${failures.length} failed`);
  for (const f of failures.slice(0, 80)) console.log('  ✗ ' + f);
  if (failures.length > 80) console.log(`  … +${failures.length - 80} more`);
  process.exitCode = failures.length ? 1 : 0;
}

void main();
