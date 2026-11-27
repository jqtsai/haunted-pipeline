// v3 R2.5: zero serious or critical axe violations on first load, after Run, with the tour open
// and with a challenge loaded.
import AxeBuilder from '@axe-core/playwright';
import { openDisclosure } from './helpers';
import { expect, test, type Page } from '@playwright/test';
async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
}
test('first load has no serious or critical violations', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await serious(page)).toEqual([]);
});
test('after Run has no serious or critical violations', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.locator('#live-status')).toContainText(/exited/i);
  await expect(page.locator('table.timeline')).toBeVisible();
  expect(await serious(page)).toEqual([]);
});
test('with forwarding off (many ghosts) has no serious or critical violations', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  await page.getByRole('switch').or(page.getByLabel(/forwarding/i)).first().click();
  expect(await serious(page)).toEqual([]);
});
test('with the tour open has no serious or critical violations', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Take the tour' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await serious(page)).toEqual([]);
  // and on a later step, when a panel is highlighted
  await page.locator('#tour-next').click();
  await page.locator('#tour-next').click();
  await expect(page.locator('.tour-highlight')).toBeVisible();
  expect(await serious(page)).toEqual([]);
});
test('with a challenge loaded has no serious or critical violations', async ({ page }) => {
  await page.goto('./');
  await openDisclosure(page, 'challenges');
  await page.locator('#challenges-mount .challenge-list button').first().click();
  await expect(page.locator('#h-challenge-active')).toBeVisible();
  expect(await serious(page)).toEqual([]);
});
