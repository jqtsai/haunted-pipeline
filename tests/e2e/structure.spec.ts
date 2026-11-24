// v3 R2.1 and R2.2: landmarks, heading order, live regions and the timeline table names.
import { expect, test } from '@playwright/test';
test('landmarks and heading order', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('banner')).toHaveCount(1);
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('contentinfo')).toHaveCount(1);
  const levels = await page.locator('h1, h2, h3, h4').evaluateAll((hs) => hs.map((x) => Number(x.tagName[1])));
  expect(levels.filter((l) => l === 1)).toHaveLength(1);
  for (let i = 1; i < levels.length; i++) expect(levels[i]! - levels[i - 1]!).toBeLessThanOrEqual(1);
  // every panel section has an accessible name
  const named = await page.locator('main > section').evaluateAll((s) => s.every((x) => !!document.getElementById(x.getAttribute('aria-labelledby') ?? '')?.textContent));
  expect(named).toBe(true);
  await expect(page.locator('#live-status')).toHaveAttribute('role', 'status');
  await expect(page.locator('#live-alert')).toHaveAttribute('role', 'alert');
});
test('timeline table has a caption, column headers, row headers and named ghost cells', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Run/ }).click();
  const table = page.locator('table.timeline');
  await expect(table).toBeVisible();
  expect(await table.locator('caption').textContent()).toMatch(/Pipeline timeline/);
  expect(await table.locator('thead th[scope="col"]').count()).toBeGreaterThan(5);
  expect(await table.locator('tbody th[scope="row"]').count()).toBeGreaterThan(5);
  const names = await table.locator('button.ghost-button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? ''));
  expect(names.length).toBeGreaterThan(0);
  for (const n of names) expect(n).toMatch(/line \d+/i);
  // forwarded cells carry the path in the accessible text
  const fwd = await table.locator('td.has-forward').first().textContent();
  expect(fwd).toMatch(/Forwarded .* via /);
});
test('forwarding switch is announced', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  await page.locator('#forwarding-switch').click();
  await expect(page.locator('#live-status')).toContainText('Forwarding off');
});
