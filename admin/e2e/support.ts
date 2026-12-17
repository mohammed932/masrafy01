import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';

export const API = process.env['E2E_API_URL'] ?? 'http://localhost:3000/api/admin';
export const ADMIN = {
  email: process.env['E2E_ADMIN_EMAIL'] ?? 'ops@masrafy.local',
  password: process.env['E2E_ADMIN_PASSWORD'] ?? 'ChangeMe_OnFirstLogin_!2026',
};

/** Sign in through the login screen, as an operator does. */
export async function signIn(page: Page): Promise<void> {
  await page.goto('/login');
  await page.fill('input[formcontrolname=email]', ADMIN.email);
  await page.fill('input[formcontrolname=password]', ADMIN.password);
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

/** A bearer token for the cleanup calls. */
export async function apiToken(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${API}/auth/login`, { data: ADMIN });
  expect(res.ok()).toBeTruthy();
  return ((await res.json()) as { data: { accessToken: string } }).data.accessToken;
}

/** Page overflow sideways — 0 on every screen. */
export async function overflowX(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

/** Uncaught page errors seen while a test runs. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

/** One row of the car pricing card's tree (v37.2.0) — the car it names and the rules under it. */
export function carNode(card: Locator, name: string): Locator {
  const exact = new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`);
  return card
    .locator('li.cpt__node')
    .filter({ has: card.page().locator('.cpt__name', { hasText: exact }) });
}

/** "Add rule" on a car of the card's rules (v37.2.2): its group's button, or — a car with no
 *  rule yet — its chip in the "Add a rule for" tray. */
export async function addRuleFor(card: Locator, name: string): Promise<void> {
  const add = card.getByRole('button', { name: `Add rule for ${name}`, exact: true });
  if ((await add.count()) > 0) await add.click();
  else await card.locator('.cpt__tray').getByRole('button', { name, exact: true }).click();
}

/** The card's car categories start folded but the first (v37.2.2): open them all to read rules. */
export async function expandAll(card: Locator): Promise<void> {
  const all = card.getByRole('button', { name: 'Expand all', exact: true });
  if ((await all.count()) > 0) await all.click();
  else {
    // Some open, some folded: fold all, then open all.
    const collapse = card.getByRole('button', { name: 'Collapse all', exact: true });
    if ((await collapse.count()) === 0) return;
    await collapse.click();
    await all.click();
  }
}
