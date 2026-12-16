// Captures documentation screenshots. Run: npx playwright test e2e/screenshots.spec.ts --project desktop  (and --project mobile)
import { test } from '@playwright/test';

test.skip(!process.env.SHOTS, 'set SHOTS=1 to capture screenshots');
const shots: Array<[string, string, (p: import('@playwright/test').Page) => Promise<void>]> = [
  ['01-landing', '#/', async () => {}],
  ['02-plan-famA', '#/plans/goal-famA', async () => {}],
  ['03-scenario-e-replanned', '#/scenarios', async (p) => { await p.getByRole('button', { name: /Run scenario E/ }).click(); await p.getByRole('heading', { name: /What changed/ }).waitFor(); }],
  ['04-community-bottlenecks', '#/community', async (p) => { await p.getByText(/One more van driver/).waitFor(); }],
  ['05-allocation-lab', '#/simulator', async () => {}],
  ['06-request-spanish', '#/request', async (p) => {
    await p.getByRole('button', { name: 'ES' }).click();
    await p.locator('#req-text').fill('Necesito 2 camas y una computadora para la tarea de mi hijo en casa. No tengo carro. Es urgente.');
    await p.getByRole('button', { name: /Convertir en una lista/ }).click();
  }],
  ['07-network', '#/network', async () => {}],
  ['08-give', '#/give', async () => {}],
];
for (const [name, hash, act] of shots) {
  test(name, async ({ page }, info) => {
    await page.goto(`/${hash}`);
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await act(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `docs/screenshots/${name}-${info.project.name}.png`, fullPage: false });
  });
}
