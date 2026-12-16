import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// every test gets a new browser context, so storage starts empty
async function fresh(page: Page, hash = '#/') {
  await page.goto(`/${hash}`);
  // close the welcome dialog
  await page.getByRole('button', { name: 'Start', exact: true }).click();
}
const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1000) < 920;

test('Scenario A: a Spanish request becomes a complete, reservable plan', async ({ page }) => {
  await fresh(page, '#/scenarios');
  await page.getByRole('button', { name: /Run scenario A/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Get two children ready for school' })).toBeVisible();
  await expect(page.getByText(/9 of 9 needs fully matched/)).toBeVisible();
  await page.getByRole('button', { name: /Reserve all proposed/ }).click();
  await expect(page.getByText(/0 proposed|1 proposed/).first()).toBeVisible();
  await expect(page.locator('.state.reserved').first()).toBeVisible();
  // a substitute is never reserved silently: it waits for a decision
  await expect(page.getByRole('button', { name: 'Accept substitute' }).first()).toBeVisible();
});

test('full handoff lifecycle with confirmation code', async ({ page }) => {
  await fresh(page, '#/plans/goal-famA');
  const firstReserve = page.getByRole('button', { name: 'Reserve', exact: true }).first();
  await firstReserve.click();
  await page.getByRole('button', { name: 'Donor confirms' }).first().click();
  const code = (await page.locator('.code').first().textContent())!.trim();
  expect(code).toMatch(/^\d{6}$/);
  await page.getByRole('button', { name: /Mark collected|Mark complete/ }).first().click();
  const codeInput = page.getByLabel(/Enter the 6-digit code/).first();
  if (await codeInput.count()) {
    await codeInput.fill('123');
    await page.getByRole('button', { name: 'Confirm delivery' }).first().click();
    await expect(page.getByRole('alert').filter({ hasText: 'does not match' })).toBeVisible();
    await codeInput.fill(code);
    await page.getByRole('button', { name: 'Confirm delivery' }).first().click();
    await page.getByRole('button', { name: 'Mark complete' }).first().click();
  }
  await expect(page.locator('.state.completed').first()).toBeVisible();
  // Impact counts only completed handoffs
  await page.goto('/#/impact');
  await expect(page.locator('.stat').first()).toContainText('1');
});

test('Scenario E: volunteer cancels, confirmed items are kept and transport is rebuilt', async ({ page }) => {
  await fresh(page, '#/scenarios');
  await page.getByRole('button', { name: /Run scenario E/ }).click();
  await expect(page.getByRole('heading', { name: /What changed and why/ })).toBeVisible();
  await expect(page.getByText(/driver .+ → .+/).first()).toBeVisible();
  await expect(page.locator('.state.confirmed').first()).toBeVisible();
  await expect(page.locator('.state.proposed')).toHaveCount(0);
});

test('a driver cancelling from inside a plan triggers a live replan', async ({ page }) => {
  await fresh(page, '#/plans/goal-shelter-room');
  await page.getByRole('button', { name: 'Driver can’t make it' }).first().click();
  await expect(page.getByRole('heading', { name: /What changed and why/ })).toBeVisible();
  await page.goto('/#/community');
  await expect(page.getByRole('heading', { name: /Recent changes and replans/ })).toBeVisible();
  await expect(page.getByText(/cancelled their volunteer trips/)).toBeVisible();
});

test('request flow: informal text → editable checklist, private details removed', async ({ page }) => {
  await fresh(page, '#/request');
  await page.getByLabel('What do you need?').fill("I'm undocumented and live at 42 Elm Street. I need 2 beds and a laptop for my son's homework at home. We don't have a car, urgent.");
  await page.getByRole('button', { name: 'Turn this into a checklist' }).click();
  await expect(page.getByText(/We removed private details/)).toBeVisible();
  await expect(page.getByText(/immigration status/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Save and build my plan' }).click();
  await expect(page).toHaveURL(/#\/plans\/goal-/);
  await expect(page.getByText(/needs fully matched/)).toBeVisible();
  // by default the person's own words are not kept at all (only the checklist); never the removed details
  await expect.poll(async () => page.evaluate(() => (localStorage.getItem('relay:v2') ?? '').includes('goal-'))).toBe(true);
  const stored = await page.evaluate(() => localStorage.getItem('relay:v2') ?? '');
  expect(stored).not.toContain('undocumented');
  expect(stored).not.toContain('Elm Street');
});

test('give flow: validation, assisted fill, publish, matches shown', async ({ page }) => {
  await fresh(page, '#/give');
  await page.getByRole('button', { name: 'Publish listing' }).click();
  await expect(page.getByRole('alert').first()).toContainText('Say what it is');
  await page.getByRole('button', { name: /Describe it/ }).click();
  await page.getByLabel(/Describe it in your own words/).fill('Two kids winter coats, youth L, like new. I can drop off.');
  await page.getByRole('button', { name: 'Fill the form from my description' }).click();
  await expect(page.getByRole('combobox', { name: 'What is it?' })).toHaveValue('Winter coat');
  await expect(page.locator('#g-a-size')).toHaveValue('youth-L');
  await expect(page.locator('#g-qty')).toHaveValue('2');
  await page.getByRole('button', { name: 'Publish listing' }).click();
  await expect(page.getByText(/Listed!|Listed\./).first()).toBeVisible();
});

test('give: a custom item outside the catalog, with the quantity stepper', async ({ page }) => {
  await fresh(page, '#/give');
  await page.getByRole('combobox', { name: 'What is it?' }).fill('Folding study table');
  await page.getByRole('option', { name: /Add “Folding study table”/ }).click();
  await page.getByLabel('What is it used for?').selectOption('desk');
  await page.getByRole('button', { name: 'One more' }).click();
  await expect(page.locator('#g-qty')).toHaveValue('2');
  await page.getByRole('button', { name: 'Publish listing' }).click();
  await expect(page.getByText(/Listed!|Listed\./).first()).toBeVisible();
  await expect(page.locator('aside')).toContainText('Folding study table');
});

test('CSV bulk import validates rows and imports the valid ones', async ({ page }) => {
  await fresh(page, '#/give');
  await page.getByRole('tab', { name: 'Bulk import (CSV)' }).click();
  await page.getByRole('button', { name: 'Load an example' }).click();
  await page.getByRole('button', { name: /Check 5 rows/ }).click();
  await expect(page.locator('.tag.brand', { hasText: '4 valid' })).toBeVisible();
  await expect(page.locator('.tag.bad', { hasText: '1 with problems' })).toBeVisible();
  await page.getByRole('button', { name: 'Import 4 valid rows' }).click();
  await expect(page.getByText('Imported 4 listings.')).toBeVisible();
});

test('discover, report, and moderate', async ({ page }) => {
  await fresh(page, '#/discover');
  await page.getByLabel('Search', { exact: true }).fill('microscope');
  await expect(page.getByText(/^\d+ results$/)).not.toHaveText('0 results');
  await page.getByRole('button', { name: /Stereo dissecting microscopes/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Report' }).click();
  await page.getByLabel('Looks like a scam').check();
  await page.getByRole('button', { name: 'Send report' }).click();
  await page.goto('/#/org');
  await expect(page.getByRole('heading', { name: 'Community reports' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove listing' }).click();
  await expect(page.getByText('No open reports.')).toBeVisible();
});

test('allocation lab compares methods with computed numbers and runs a disruption test', async ({ page }) => {
  await fresh(page, '#/simulator');
  await expect(page.getByRole('columnheader', { name: /First come, first served/ }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Most items moved' }).click();
  await page.getByRole('button', { name: /Cancel each of the \d+ drivers/ }).click();
  await expect(page.getByRole('rowheader', { name: /Relay replan \(stable\)/ })).toBeVisible();
});

test('Spanish UI persists across reloads', async ({ page }) => {
  await fresh(page);
  await page.getByRole('button', { name: 'ES', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Convertir lo que tenemos');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Convertir lo que tenemos');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
});

test('keyboard: skip link and graph nodes', async ({ page }) => {
  test.skip(isMobile(page), 'keyboard test runs on desktop');
  await fresh(page, '#/plans/goal-lincoln-lab');
  await page.reload(); // onboarding done: a returning visitor's first Tab lands on the skip link
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const node = page.locator('.graph .node').first();
  await node.focus();
  await page.keyboard.press('Enter');
  await expect(node).toHaveAttribute('aria-pressed', 'true');
});

test('mobile layout: bottom navigation and no horizontal overflow', async ({ page }) => {
  test.skip(!isMobile(page), 'mobile only');
  await fresh(page);
  for (const route of ['#/', '#/discover', '#/plans/goal-famA', '#/community', '#/simulator', '#/give', '#/request']) {
    await page.goto(`/${route}`);
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, window.innerWidth) - screen.width);
    expect(overflow, route).toBeLessThanOrEqual(1);
  }
  await expect(page.getByRole('navigation', { name: 'Menu' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: 'More' }).click();
  const link = page.getByRole('navigation', { name: 'More' }).getByRole('link', { name: 'Allocation lab' });
  await expect(link).toBeInViewport();
  await link.click();
  await expect(page).toHaveURL(/simulator/);
});

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker?.ready; });
  await page.reload(); // let the service worker control the page and cache assets
  await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('link', { name: /Relay — home/ })).toBeVisible();
  await expect(page.getByText(/You are offline/)).toBeVisible();
  await context.setOffline(false);
});

for (const route of ['#/', '#/discover', '#/give', '#/request', '#/plans/goal-famA', '#/community', '#/simulator', '#/network', '#/campaigns', '#/campaigns/c-winter', '#/map', '#/insights', '#/tradeoffs', '#/business', '#/passport/pc-bl-laptops', '#/volunteer']) {
  test(`accessibility: no serious violations on ${route}`, async ({ page }) => {
    await fresh(page, route);
    await page.waitForTimeout(300);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${v.id}: ${v.nodes.length} × ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  });
}

test('Scenario B: lab equipment from several donors, slides held for microscopes', async ({ page }) => {
  await fresh(page, '#/scenarios');
  await page.getByRole('button', { name: /Run scenario B/ }).click();
  await expect(page).toHaveURL(/goal-lincoln-lab/);
  const donors = await page.locator('.alloc').evaluateAll((els) => new Set(els.map((e) => e.textContent?.match(/From ([^\n]+?)(Volunteer|Donor|No transport|Requester|$)/)?.[1])).size);
  expect(donors).toBeGreaterThanOrEqual(2);
  // stereo microscopes are never offered for a 400× need, whatever their description says
  await expect(page.locator('.alloc', { hasText: 'Stereo' })).toHaveCount(0);
});

test('Scenario C: business furniture moves only because a volunteer driver is booked', async ({ page }) => {
  await fresh(page, '#/scenarios');
  await page.getByRole('button', { name: /Run scenario C/ }).click();
  await expect(page).toHaveURL(/goal-shelter-room/);
  await expect(page.locator('.alloc', { hasText: 'Northwind' }).first()).toContainText('Volunteer driver');
});

test('Scenario D: schools compete for computers — fair split vs first come', async ({ page }) => {
  await fresh(page, '#/scenarios');
  await page.getByRole('button', { name: /Run scenario D/ }).click();
  await expect(page).toHaveURL(/simulator/);
  const row = page.getByRole('row', { name: /Least-served request/ });
  await expect(row).toContainText('17%');
});

test('Scenario F: the community dashboard names the resource that unlocks the most', async ({ page }) => {
  await fresh(page, '#/scenarios');
  await page.getByRole('button', { name: /Run scenario F/ }).click();
  await expect(page).toHaveURL(/community/);
  await expect(page.getByText(/One more van driver, weekday daytime/)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('+2 complete requests').first()).toBeVisible();
});

test('allocation lab shows who got the scarce computers under each method', async ({ page }) => {
  await fresh(page, '#/simulator');
  const row = page.getByRole('region', { name: 'Who got the scarce items?' }).getByRole('row', { name: /Take-home computers/ });
  await expect(row).toBeVisible();
  await expect(row.getByRole('cell')).not.toHaveCount(0);
});

test('winter drive: progress comes from the plan and a pledge counts toward it', async ({ page }) => {
  await fresh(page, '#/campaigns/c-winter');
  await expect(page.getByRole('heading', { level: 1, name: 'Winter warmth drive' })).toBeVisible();
  const ifConfirmed = async () => Number((await page.locator('.stat', { hasText: 'if every match is confirmed' }).locator('b').textContent())!.replace('%', ''));
  const before = await ifConfirmed();
  await page.getByRole('link', { name: 'Give to this drive' }).click();
  await expect(page.getByText('Giving to: Winter warmth drive')).toBeVisible();
  await page.getByRole('button', { name: /Describe it/ }).click();
  await page.getByLabel(/Describe it in your own words/).fill('Five winter coats, adult L, like new.');
  await page.getByRole('button', { name: 'Fill the form from my description' }).click();
  await expect(page.locator('#g-a-size')).toHaveValue('adult-L');
  await page.getByRole('button', { name: 'Publish listing' }).click();
  await expect(page.getByText(/Listed!|Listed\./).first()).toBeVisible();
  await page.goto('/#/campaigns/c-winter');
  await expect.poll(ifConfirmed).toBeGreaterThan(before);
});

test('relay for business: cost inputs drive the savings estimate; records carry no tax claim', async ({ page }) => {
  await fresh(page, '#/business');
  await page.getByRole('button', { name: 'Open as Northwind Office Partners' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Northwind Office Partners' })).toBeVisible();
  await expect(page.getByText('$69.00 per unit', { exact: false })).toBeVisible();
  await page.getByRole('tab', { name: 'Sites & costs' }).click();
  await page.getByLabel('Disposal cost per unit (USD)').fill('10');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('tab', { name: 'Overview' }).click();
  await expect(page.getByText('$34.00 per unit', { exact: false })).toBeVisible();
  await page.getByRole('tab', { name: 'Records & impact' }).click();
  await expect(page.getByText(/not tax receipts/)).toBeVisible();
});
