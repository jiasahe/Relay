// Captures documentation screenshots. Run: npx playwright test e2e/screenshots.spec.ts --project desktop  (and --project mobile)
import { test } from '@playwright/test';

test.skip(!process.env.SHOTS, 'set SHOTS=1 to capture screenshots');
const shots: Array<[string, string, (p: import('@playwright/test').Page) => Promise<void>]> = [
  ['20-pulse','#/pulse', async p=>{await p.locator('.pulse-step').click();await p.locator('.pulse-step').click();await p.locator('.pulse-together').waitFor()}],
  ['21-batch','#/pulse?stock=1', async p=>{await p.getByText('Try a hotel renovation').click();await p.getByLabel('I can deliver within 12 km').check();await p.getByLabel('Disposal $/unit').fill('12')}],
  ['01-landing', '#/', async () => {}],
  ['18-discover', '#/discover', async () => {}],
  ['19-study', '#/', async p=>{for (const row of await p.locator('.connections button').all()) await row.click()}],
  ['02-plan-famA', '#/plans/goal-famA', async () => {}],
  ['03-scenario-e-replanned', '#/scenarios', async (p) => { await p.getByRole('button', { name: /Run scenario E/ }).click(); await p.getByRole('heading', { name: /What changed/ }).waitFor(); }],
  ['04-community-bottlenecks', '#/community', async (p) => { await p.getByText(/One more van driver/).waitFor(); }],
  ['05-allocation-lab', '#/simulator', async () => {}],
  ['06-request-spanish', '#/request', async (p) => {
    await p.getByRole('button', { name: 'ES', exact: true }).click();
    await p.locator('#req-text').fill('Necesito 2 camas y una computadora para la tarea de mi hijo en casa. No tengo carro. Es urgente.');
    await p.getByRole('button', { name: /Convertir en una lista/ }).click();
  }],
  ['07-network', '#/network', async () => {}],
  ['08-give', '#/give', async () => {}],
  ['09-drives', '#/campaigns', async () => {}],
  ['10-drive-meals', '#/campaigns/c-meals', async (p) => { await p.getByRole('button', { name: 'Find out' }).click(); await p.getByText(/items for this drive/).first().waitFor(); }],
  ['11-tradeoffs', '#/tradeoffs', async (p) => { await p.getByRole('heading', { name: 'Best match for your priorities' }).waitFor(); }],
  ['12-map', '#/map', async () => {}],
  ['13-insights', '#/insights', async () => {}],
  ['14-business', '#/business', async (p) => { await p.getByRole('button', { name: 'Open as Northwind Office Partners' }).click(); }],
  ['15-business-pickups', '#/business', async (p) => { await p.getByRole('button', { name: 'Open as Northwind Office Partners' }).click(); await p.getByRole('tab', { name: 'Pickups' }).click(); }],
  ['16-passport', '#/passport/pc-bl-laptops', async () => {}],
  ['17-volunteer', '#/volunteer', async () => {}],
];
for (const [name, hash, act] of shots) {
  test(name, async ({ page }, info) => {
    await page.goto(`/${hash}`);
    await page.locator('main h1').first().waitFor();
    await act(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `docs/screenshots/${name}-${info.project.name}.png`, fullPage: false });
  });
}
