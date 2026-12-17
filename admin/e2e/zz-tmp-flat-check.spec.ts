// TEMPORARY verification script — deleted after the run. Writes nothing.
import { test, expect } from '@playwright/test';
import { signIn, overflowX, watchErrors } from './support';

interface SQ { code: string; displayOrder: number; questionEn: string }
interface SP { code: string; displayOrder: number; titleEn: string; questions: SQ[] }
interface SC { category: string; pages: SP[] }

for (const dir of ['ltr', 'rtl'] as const) {
  test(`program step 2 is one flat list with folds (${dir})`, async ({ page }) => {
    const errors = watchErrors(page);
    const consoleErrs: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrs.push(m.text());
    });
    const writes: string[] = [];
    page.on('request', (r) => {
      if (r.method() !== 'GET' && /question-order|question-additions/.test(r.url())) writes.push(r.url());
    });
    await signIn(page);
    const servedP = page.waitForResponse(
      (r) => r.url().includes('/questionnaire/served') && r.request().method() === 'GET',
    );
    await page.goto('/program-catalog/amir_program?step=2');
    const body = (await (await servedP).json()) as { data: SC[] };
    if (dir === 'rtl') await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    const list = page.locator('app-served-pages');
    await expect(list).toBeVisible();
    const tag = `${dir}/${test.info().project.name}`;

    // No page headings.
    expect(await list.locator('h3, .page-title').count()).toBe(0);
    console.log(tag, 'summary', await page.locator('.asks-summary').textContent());

    // Folds: a toggle under each question with 3+ follow-ups, shut at first.
    const toggles = list.locator('.fold');
    const nT = await toggles.count();
    const rowsFolded = await list.locator('.row').count();
    console.log(tag, 'toggles', nT, 'rows drawn folded', rowsFolded);
    if (nT > 0) {
      const t = toggles.first();
      await expect(t).toHaveAttribute('aria-expanded', 'false');
      console.log(tag, 'toggle text', (await t.textContent())?.replace(/\s+/g, ' ').trim());
      await page.screenshot({ path: `/private/tmp/claude-502/s/630360520138/scratchpad/fold-shut-${dir}-${test.info().project.name}.png`, fullPage: true });
      await t.click();
      await expect(t).toHaveAttribute('aria-expanded', 'true');
      const rowsOpen = await list.locator('.row').count();
      console.log(tag, 'rows after open', rowsOpen);
      expect(rowsOpen).toBeGreaterThan(rowsFolded);
      await page.screenshot({ path: `/private/tmp/claude-502/s/630360520138/scratchpad/fold-open-${dir}-${test.info().project.name}.png`, fullPage: true });
    }
    // Numbers only grow (a shut fold skips its follow-ups' numbers).
    const nums = (await list.locator('.row .num').allTextContents()).map((t) => Number(t.trim()));
    expect(nums[0]).toBe(1);
    nums.forEach((n, i) => i > 0 && expect(n).toBeGreaterThan(nums[i - 1]!));
    expect(await overflowX(page)).toBe(0);

    // Change order: every row drawn, numbered 1..n, no toggles; the 1st question of the 2nd
    // screen cannot move up past the 1st screen.
    const sc = body.data[0];
    const pages = [...(sc?.pages ?? [])]
      .filter((p) => p.questions.length > 0)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    console.log(tag, 'screens', pages.map((p) => `${p.titleEn}:${p.questions.length}`));
    await page.getByRole('button', { name: 'Change order' }).click();
    expect(await list.locator('.fold').count()).toBe(0);
    const all = (await list.locator('.row .num').allTextContents()).map((t) => Number(t.trim()));
    all.forEach((n, i) => expect(n).toBe(i + 1));
    const second = pages[1];
    if (second !== undefined) {
      const firstOfSecond = [...second.questions].sort((a, b) => a.displayOrder - b.displayOrder)[0]!;
      await page.locator(`#srvp-up-${firstOfSecond.code}`).click();
      await expect(page.locator('.ant-message')).toContainText('different screens');
      console.log(tag, 'refusal', await page.locator('.ant-message').textContent());
    }
    expect(await overflowX(page)).toBe(0);
    await page.getByRole('button', { name: 'Done' }).click();
    expect(writes).toEqual([]);
    expect(errors).toEqual([]);
    console.log(tag, 'console errors', consoleErrs);
  });
}
