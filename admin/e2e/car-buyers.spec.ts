import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { API, apiToken, carNode, expandAll, overflowX, signIn, watchErrors } from './support';

/**
 * The seeded no-payslip car loan, end to end (v37.2.0): "Car Buyers Program" sold by four banks,
 * each with a New-cars and a Used-cars program filled completely by `seed:sheet-figures`
 * (`car-buyers-programs.ts`, cards from `scripts/gen-car-buyers-cards.ts`).
 *
 *  1. As an admin: every program's page reads its card back, and the edit form opens it on the card.
 *  2. As a customer would in the app: the Matching simulator — Auto Loan → Car Buyers Program →
 *     every question answered → Run — and the offers shown, and the programs hidden with why.
 *
 * Read-only: it saves nothing, so it runs against the seeded data as it is.
 */

type Json = Record<string, unknown>;

const NAME_KEY = 'car_buyers_program';
const BANKS = [
  {
    bank: 'Crédit Agricole Egypt',
    name: 'Agricole Car Buyers',
    newCode: 'CRE-CAR-3743',
    usedCode: 'CRE-CAR-BUYERS-USED',
  },
  { bank: 'Bank NXT', name: 'NXT Car', newCode: 'BANK-CAR-EA65', usedCode: 'BANK-CAR-BUYERS-USED' },
  {
    bank: 'Banque Misr',
    name: 'Banque Misr Car Buyers',
    newCode: 'BANQUE-CAR-0549',
    usedCode: 'BANQUE-CAR-BUYERS-USED',
  },
  {
    bank: 'National Bank of Egypt',
    name: 'NBE Auto Loan',
    newCode: 'NATIONAL-CAR-C483',
    usedCode: 'NATIONAL-CAR-BUYERS-USED',
  },
] as const;

interface ServedQuestion {
  code: string;
  questionEn: string;
  type: string;
  options: Array<{ code: string; labelEn: string }>;
}

async function servedQuestions(
  request: APIRequestContext,
  token: string,
): Promise<ServedQuestion[]> {
  const res = await request.get(`${API}/questionnaire/served?programNameKey=${NAME_KEY}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const data = ((await res.json()) as { data: Json[] }).data;
  const car = data.find((d) => d['category'] === 'car')!;
  return (car['pages'] as Json[]).flatMap((p) => p['questions'] as ServedQuestion[]);
}

/** One answer per question code: an option code, several, or a typed value. */
type Answers = Record<string, string | string[]>;

const year = new Date().getFullYear();

/** What every story answers the same way. */
const BASE: Answers = {
  months_in_current_job: '36',
  can_transfer_salary: 'yes',
  residence_governorate: 'giza',
  residence_area: 'Dokki',
  repayment_period_months: '48',
  are_you_already_client_in_bank: 'yes',
  // The admin's own test question: "option 1" adds 2.3 rate points to every offer (an answer's
  // offer effect). The story answers the one that changes nothing.
  mokh_question: 'option_2',
  current_loans: ['none'],
  i_score_band: 'above_625',
  car_fuel_type: 'petrol_diesel',
  car_price: '1000000',
  total_savings: '600000',
  green_buyer_type: 'instalment_buyer',
  home_ownership: 'owned_by_me',
};

/** A label as a literal inside a pattern. */
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Pick a value from a searchable dropdown by its exact label. */
async function pickFromSelect(page: Page, select: Locator, label: string): Promise<void> {
  await select.click();
  // Search by the plain words before any dash (an em dash typed into the search finds nothing).
  await page.keyboard.type(label.split(' — ')[0]!);
  const exact = new RegExp(`^\\s*${escape(label)}\\s*$`);
  await page.locator('.ant-select-item-option-content', { hasText: exact }).first().click();
}

/**
 * Walk the simulator's wizard the way an applicant walks the app: each question on the page
 * answered from `answers` by its code (read off the question's text), the first answer for a
 * required question the story does not care about, an optional one left blank; Next until the
 * review, then Run.
 */
async function walk(page: Page, questions: ServedQuestion[], answers: Answers): Promise<void> {
  const byText = new Map(questions.map((q) => [q.questionEn.trim(), q]));
  const headingOf = async (block: Locator): Promise<string> =>
    (await block.locator('h2.q-text').innerText()).replace(/\s*optional\s*$/i, '').trim();
  // The picked program's own questions load after the pick: wait until the page shows only them.
  await expect
    .poll(async () => {
      const headings = await Promise.all((await page.locator('.q-block').all()).map(headingOf));
      return headings.length > 0 && headings.every((h) => byText.has(h));
    })
    .toBe(true);
  for (let guard = 0; guard < 40; guard++) {
    const run = page.getByRole('button', { name: /Run simulation/ });
    if (await run.isVisible().catch(() => false)) {
      await run.click();
      return;
    }
    // Twice, the list read afresh: an answer can open a follow-up on the same page.
    for (let pass = 0; pass < 2; pass++)
      for (const block of await page.locator('.q-block').all()) {
        const heading = (await block.locator('h2.q-text').innerText())
          .replace(/\s*optional\s*$/i, '')
          .trim();
        const q = byText.get(heading);
        if (!q) throw new Error(`a question the served list does not have: "${heading}"`);
        const optional = (await block.locator('.opt-tag').count()) > 0;
        const want = answers[q.code];
        if (want === undefined && optional) continue;
        const labelOf = (code: string): string =>
          q.options.find((o) => o.code === code)?.labelEn ?? code;
        const select = block.locator('nz-select');
        if ((await select.count()) > 0) {
          if (
            (await select.locator('.ant-select-selection-item').count()) > 0 &&
            want === undefined
          )
            continue;
          await pickFromSelect(
            page,
            select,
            labelOf(typeof want === 'string' ? want : q.options[0]!.code),
          );
          continue;
        }
        if (q.type === 'MULTI_SELECT') {
          for (const code of Array.isArray(want) ? want : [q.options[0]!.code]) {
            const opt = block.locator('.opt.multi', { hasText: labelOf(code) }).first();
            if ((await opt.getAttribute('aria-pressed')) !== 'true') await opt.click();
          }
          continue;
        }
        if (q.options.length > 0) {
          const label = labelOf(typeof want === 'string' ? want : q.options[0]!.code);
          await block
            .locator('.opt', {
              has: page.locator('.opt-label', {
                hasText: new RegExp(`^\\s*${escape(label)}\\s*$`),
              }),
            })
            .first()
            .click();
          continue;
        }
        // A number or a text: the story's figure, or the lowest the question's own range allows.
        const box = block.locator('input:visible').first();
        const min = /Between ([\d,]+) and/.exec(await block.innerText())?.[1]?.replace(/,/g, '');
        await box.fill(
          typeof want === 'string' ? want : min !== undefined && Number(min) > 0 ? min : '1',
        );
      }
    const next = page.getByRole('button', { name: 'Next', exact: true });
    await expect(next).toBeEnabled();
    await next.click();
  }
  throw new Error('the wizard never reached Run simulation');
}

interface Offer {
  program: string;
  rate: number;
  installment: string;
}

async function offers(page: Page): Promise<Offer[]> {
  await expect(page.getByRole('heading', { name: 'Results' })).toBeVisible();
  const out: Offer[] = [];
  for (const card of await page.locator('li.match').all()) {
    const rateText = (await card.locator('.m-figs dd.numeric').first().innerText()).replace(
      /[%\s,]/g,
      '',
    );
    out.push({
      program: (await card.locator('.m-prog').innerText()).trim(),
      rate: Number(rateText),
      installment: (await card.locator('.m-anchor-num').innerText()).replace(/\s+/g, ' ').trim(),
    });
  }
  return out;
}

async function hidden(page: Page): Promise<Array<{ program: string; why: string }>> {
  const box = page.locator('details.hidden-progs');
  if ((await box.count()) === 0) return [];
  await box.locator('summary').click();
  const out: Array<{ program: string; why: string }> = [];
  for (const li of await box.locator('li').all()) {
    out.push({
      program: (await li.locator('.needs-prog').innerText()).trim(),
      why: (await li.locator('.hidden-why').innerText()).trim(),
    });
  }
  return out;
}

const rateOf = (list: Offer[], program: string): number | undefined =>
  list.find((o) => o.program === program)?.rate;

test('admin: the eight Car Buyers programs are complete and open on the car pricing card', async ({
  page,
  request,
}) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  const token = await apiToken(request);
  for (const b of BANKS) {
    for (const [code, condition] of [
      [b.newCode, 'new'],
      [b.usedCode, 'used'],
    ] as const) {
      const res = await request.get(`${API}/bank-programs/${code}`, {
        headers: { authorization: `Bearer ${token}` },
      });
      const p = ((await res.json()) as { data: Json }).data;
      expect(p['active'], code).toBe(true);
      expect(p['carCondition'], code).toBe(condition);
      expect((p['requiredDocuments'] as string[]).length, code).toBeGreaterThanOrEqual(5);
      expect((p['tenor'] as Json)['maxMonths'], code).toBe(condition === 'new' ? 84 : 60);
      expect((p['pricing'] as Json)['rateByFact'], code).toBeTruthy();
      expect((p['fees'] as Json)['carInsuranceRateByFact'], code).toBeTruthy();
      if (condition === 'used')
        expect((p['tenor'] as Json)['maxVehicleAgeYearsByFact'], code).toBeTruthy();
      else expect((p['pricing'] as Json)['interestFreeYearsByFact'], code).toBeTruthy();
    }
  }

  await signIn(page);
  // Every page reads its card back as sentences.
  for (const b of BANKS) {
    await page.goto(`/banks/programs/${b.newCode}`);
    await expect(page.getByRole('heading', { name: 'Pricing by down payment' })).toBeVisible();
    await expect(
      page.getByText('Category Chinese · Electric · 30–50%, 50–80% → Longest term 6 years'),
    ).toBeVisible();
    await expect(page.getByText(/Brand BMW · Electric · 30–50% → Rate/)).toBeVisible();
    await page.goto(`/banks/programs/${b.usedCode}`);
    await expect(page.getByRole('heading', { name: 'Pricing by down payment' })).toBeVisible();
    await expect(
      page.getByText('Category Japanese · all bands → Oldest car 7 years old'),
    ).toBeVisible();
    await expect(
      page.getByText('Category Chinese · Electric · all bands → Oldest car 3 years old'),
    ).toBeVisible();
    expect(await overflowX(page)).toBe(0);
  }
  // The edit form opens a used program on the card: three bands, the top one at 0%.
  await page.goto(`/banks/programs/${BANKS[3].usedCode}/edit`);
  await page.locator('app-wizard-steps').getByText('Money').click();
  const card = page.locator('app-car-pricing-card');
  await expect(card.locator('input[aria-label="Rate"]')).toHaveCount(3);
  await expect(card.locator('input[aria-label="Rate"]').last()).toHaveValue('0');
  await expandAll(card);
  await expect(carNode(card, 'Korean')).toContainText('all bands → Oldest car 7 years old');
  // v37.2.0 — the tree: a model under its brand under its category, each with its own rule.
  await expect(carNode(card, 'Hyundai Elantra')).toContainText(
    'all bands → Oldest car 9 years old',
  );
  await expect(carNode(card, 'Toyota Corolla')).toContainText(
    'all bands → Oldest car 10 years old',
  );
  expect(await overflowX(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('customer: the Matching simulator answers like the app and shows the right offers', async ({
  page,
  request,
}) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  const questions = await servedQuestions(request, await apiToken(request));
  await signIn(page);

  const story = async (
    answers: Answers,
  ): Promise<{ shown: Offer[]; notShown: Array<{ program: string; why: string }> }> => {
    await page.goto('/matching-simulator');
    await page.getByRole('radio', { name: 'Auto Loan' }).click();
    // The income type comes before the program, as in the app; nothing is asked until both.
    await page.getByRole('radio', { name: 'Surrogate' }).click();
    await pickFromSelect(page, page.locator('.filter-select'), 'Car Buyers Program');
    await expect(page.locator('.q-block').first()).toBeVisible();
    await walk(page, questions, { ...BASE, ...answers });
    const shown = await offers(page);
    expect(await overflowX(page)).toBe(0);
    return { shown, notShown: await hidden(page) };
  };
  const NEW = (b: (typeof BANKS)[number]) => `${b.name} — New cars`;
  const USED = (b: (typeof BANKS)[number]) => `${b.name} — Used cars`;

  // 1. A new Toyota, 30% down: the four new-car programs, at each bank's 30–50% rate.
  {
    const { shown, notShown } = await story({
      car_condition: 'new',
      car_category: 'japanese',
      what_brand_is_the_car: 'toyota',
      what_model_is_the_car: 'toyota_yaris',
      car_down_payment: '300000',
    });
    expect(shown.map((o) => o.program).sort()).toEqual(BANKS.map(NEW).sort());
    expect(BANKS.map((b) => rateOf(shown, NEW(b)))).toEqual([12, 12.5, 11, 10]);
    expect(
      notShown
        .filter((h) => /other kind of car/.test(h.why))
        .map((h) => h.program)
        .sort(),
    ).toEqual(BANKS.map(USED).sort());
    // An offer opens with its details.
    await page.locator('li.match').first().click();
    await expect(page.locator('.ant-drawer-content')).toBeVisible();
  }

  // 2. A new Toyota, 85% down over 36 months: the 0% band at every bank — 150,000 + 2% fees ÷ 36.
  {
    const { shown } = await story({
      car_condition: 'new',
      car_category: 'japanese',
      what_brand_is_the_car: 'toyota',
      what_model_is_the_car: 'toyota_yaris',
      car_down_payment: '850000',
      repayment_period_months: '36',
    });
    expect(shown).toHaveLength(4);
    for (const o of shown) {
      expect(o.rate, o.program).toBe(0);
      expect(o.installment, o.program).toMatch(/^4,250(\.00)? EGP$/);
    }
  }

  // 2b. A new Toyota Corolla, 30% down: the Corolla's own rate (a model rule, v37.2.0) beats
  //     the 30–50% band at every bank.
  {
    const { shown } = await story({
      car_condition: 'new',
      car_category: 'japanese',
      what_brand_is_the_car: 'toyota',
      what_model_is_the_car: 'toyota_corolla',
      car_down_payment: '300000',
    });
    expect(BANKS.map((b) => rateOf(shown, NEW(b)))).toEqual([10.5, 11, 9.5, 8.5]);
  }

  // 2c. A used Toyota Corolla, 10 years old: the Corolla's own limit (10) beats Japanese (7).
  {
    const { shown } = await story({
      car_condition: 'used',
      car_category: 'japanese',
      what_brand_is_the_car: 'toyota',
      what_model_is_the_car: 'toyota_corolla',
      car_model_year: String(year - 10),
      car_down_payment: '400000',
    });
    expect(BANKS.map((b) => rateOf(shown, USED(b)))).toEqual([16, 17, 15.5, 15]);
  }

  // 3. A used BYD (Chinese), 5 years old, 40% down: financed (Chinese limit 5) at the used rates.
  {
    const { shown } = await story({
      car_condition: 'used',
      car_category: 'chinese',
      what_brand_is_the_car: 'byd',
      what_model_is_the_car: 'byd_dolphin',
      car_model_year: String(year - 5),
      car_down_payment: '400000',
    });
    expect(shown.map((o) => o.program).sort()).toEqual(BANKS.map(USED).sort());
    expect(BANKS.map((b) => rateOf(shown, USED(b)))).toEqual([16, 17, 15.5, 15]);
  }

  // 4. The same BYD, 6 years old: too old everywhere — no offer, every used program says why.
  {
    const { shown, notShown } = await story({
      car_condition: 'used',
      car_category: 'chinese',
      what_brand_is_the_car: 'byd',
      what_model_is_the_car: 'byd_dolphin',
      car_model_year: String(year - 6),
      car_down_payment: '400000',
    });
    expect(shown).toEqual([]);
    expect(
      notShown
        .filter((h) => /model year/.test(h.why))
        .map((h) => h.program)
        .sort(),
    ).toEqual(BANKS.map(USED).sort());
  }

  // 5. A used Mercedes-Benz, 12 years old: its own limit (12) beats European (10), at its own rate.
  {
    const { shown } = await story({
      car_condition: 'used',
      car_category: 'european',
      what_brand_is_the_car: 'mercedes_benz',
      what_model_is_the_car: 'mercedes_benz_c_200',
      car_model_year: String(year - 12),
      car_down_payment: '400000',
    });
    expect(BANKS.map((b) => rateOf(shown, USED(b)))).toEqual([14, 15, 13.5, 13]);
  }

  expect(errors).toEqual([]);
});
