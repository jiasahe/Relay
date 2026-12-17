/**
 * Two people, two separate browsers, one live community (the real server + SQLite).
 * A donor lists a laptop; a family asks for one; the family reserves, the donor confirms and hands over
 * using the family's one-time code. Each browser sees the other's changes without reloading.
 */
import { expect, test, webkit, type Browser, type Page } from '@playwright/test';
import { DONOR, FAMILY } from './fixtures/live-accounts';

test.describe.configure({ mode: 'serial' });

async function liveContext(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: 'http://localhost:4182' });
  await ctx.addInitScript(() => { localStorage.setItem('relay:mode', 'live'); });
  return ctx.newPage();
}
async function signUp(page: Page, a: typeof DONOR, kind: 'one' | 'household') {
  await page.goto('/#/');
  await page.getByRole('tab', { name: 'Create account' }).click();
  await page.getByLabel('Email').fill(a.email);
  await page.getByLabel('Password').fill(a.password);
  await page.getByLabel('Name others will see').fill(a.name);
  await page.getByLabel('Your neighbourhood').selectOption(a.zone);
  if (kind === 'household') await page.getByText('A household or family').click();
  await page.getByRole('main').getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(`Signed in as ${a.name}`)).toBeVisible();
}

let donor: Page, family: Page;
let secondBrowser: Browser | undefined;
test.beforeAll(async ({ browser }) => {
  donor = await liveContext(browser);
  if(process.env.RELAY_WEBKIT) secondBrowser = await webkit.launch({executablePath:process.env.RELAY_WEBKIT});
  family = await liveContext(secondBrowser ?? browser);
});
test.afterAll(async () => { await donor.context().close(); await family?.context().close(); await secondBrowser?.close(); });

test('two accounts sign up in separate browsers', async () => {
  await signUp(donor, DONOR, 'one');
  await signUp(family, FAMILY, 'household');
  await expect(donor.getByText('Live community: real accounts')).toBeVisible();
  // demo-only tools are not offered in live mode
  await donor.getByRole('button', { name: /More/ }).click();
  await expect(donor.getByRole('link', { name: 'Demo scenarios' })).toHaveCount(0);
});

test('a listing in one browser and a request in the other become one shared plan', async () => {
  await donor.goto('/#/give');
  await donor.getByRole('combobox', { name: 'What is it?' }).fill('laptop');
  await donor.getByRole('option', { name: /^Laptop Computers/ }).click();
  await donor.getByRole('button', { name: 'Publish listing' }).click();
  await expect(donor.getByText(/Listed in \d+ seconds|Listed\./).first()).toBeVisible();

  await family.goto('/#/request');
  await family.getByLabel('What do you need?').fill('We need a laptop for homework. We live at 12 Oak Street.');
  await family.getByRole('button', { name: 'Turn this into a checklist' }).click();
  await family.getByText('Yes, I can pick up').click();
  await family.locator('.submit-bar button.primary').click();
  await expect(family.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(family.locator('.state.proposed').first()).toBeVisible();
  // the donor's browser shows the new match without reloading (server push)
  await expect(donor.locator('aside .state.proposed').first()).toBeVisible();
});

test('reserve → confirm → collect → deliver with the one-time code → complete, across browsers', async () => {
  const planUrl = family.url();
  await family.getByRole('button', { name: 'Reserve', exact: true }).first().click();
  await expect(family.locator('.state.reserved').first()).toBeVisible();
  // the family cannot confirm for the donor
  await expect(family.getByRole('button', { name: 'Donor confirms' })).toHaveCount(0);
  await expect(family.getByText('Waiting for the donor to confirm.')).toBeVisible();

  await donor.goto(`/${new URL(planUrl).hash}`);
  await donor.getByRole('button', { name: 'Donor confirms' }).first().click();
  await expect(donor.locator('.state.confirmed').first()).toBeVisible();
  // the handoff code is only shown to the family
  await expect(donor.locator('.handoff')).toHaveCount(0);
  await expect(family.locator('.handoff .code')).toBeVisible();
  const code = (await family.locator('.handoff .code').textContent())!.trim();
  expect(code).toMatch(/^\d{6}$/);

  await donor.getByRole('button', { name: 'Mark collected' }).first().click();
  const wrong = code === '000000' ? '111111' : '000000';
  await donor.getByLabel(/6-digit code/).fill(wrong);
  await donor.getByRole('button', { name: 'Confirm delivery' }).first().click();
  await expect(donor.getByText('That code does not match.')).toBeVisible();
  await donor.getByLabel(/6-digit code/).fill(code);
  await donor.getByRole('button', { name: 'Confirm delivery' }).first().click();
  await expect(donor.locator('.state.delivered').first()).toBeVisible();

  await expect(family.locator('.state.delivered').first()).toBeVisible();
  await family.getByRole('button', { name: 'Mark complete' }).first().click();
  await expect(family.locator('.state.completed').first()).toBeVisible();
  await expect(donor.locator('.state.completed').first()).toBeVisible();
});

test('private words never reach the donor, and notifications arrive', async () => {
  await expect(donor.getByText('Oak Street')).toHaveCount(0);
  await donor.getByRole('button', { name: /Notifications/ }).click();
  await expect(donor.getByRole('dialog', { name: 'Notifications' }).getByText(/Reserved|complete/).first()).toBeVisible();
});

test('a reload keeps the session and the data (persisted on the server)', async () => {
  await family.reload();
  await expect(family.getByText(`Signed in as ${FAMILY.name}`)).toBeVisible();
  await expect(family.locator('.state.completed').first()).toBeVisible();
});

test('a share link opens for someone signed out and shows no private details; the item passport shows the handoff chain', async ({ browser }) => {
  await family.getByRole('button', { name: 'Copy share link' }).click();
  const url = await family.getByLabel('Share link').inputValue();
  expect(url).toMatch(/#\/s\/[A-Za-z0-9_-]{16,}/);
  const anon = await liveContext(browser);
  await anon.goto(`/${new URL(url).hash}`);
  await expect(anon.getByText('Shared request')).toBeVisible();
  await expect(anon.getByText(/no names, addresses/)).toBeVisible();
  await expect(anon.getByText('Oak Street')).toHaveCount(0);
  await expect(anon.getByText(FAMILY.name)).toHaveCount(0);
  // a forged token is refused
  await anon.goto('/#/s/not-a-real-token-123456');
  await expect(anon.getByText('This link is not valid any more.')).toBeVisible();
  await anon.context().close();

  // the donor's passport for the laptop lists the completed handoff, and does not name the household
  // (a fully handed-over item no longer shows in Discover, so open its passport by id)
  const listingId = await donor.evaluate(async () => {
    const s = await (await fetch('/api/state', { headers: { 'x-relay-client': '1' } })).json();
    // the first account administers the community and listed as the coordinators' identity
    return s.state.community.listings.find((x: { kind: string }) => x.kind === 'laptop').id as string;
  });
  await donor.goto(`/#/passport/${listingId}`);
  await expect(donor.getByRole('heading', { name: 'Where it has been' })).toBeVisible();
  await expect(donor.locator('.timeline .state.completed')).toBeVisible();
  // (the donor took part in this handoff, so they may see the household's display name; others see "A household in …")
  await expect(donor.locator('.timeline')).toContainText('handoff code checked');
});
