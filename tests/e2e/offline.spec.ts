// v3 R7: after one visit the service worker has cached the site, and it loads and runs with the network off.
import { expect, test } from '@playwright/test';
test('loads and runs offline after the first visit', async ({ page, context }) => {
  await page.goto('./');
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toMatch(/\/haunted-pipeline\/$/);
  // the worker must control the page before the network goes away
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Haunted Pipeline');
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.locator('#console-output')).toContainText('55');
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href)).json());
  expect(manifest.start_url).toBe('/haunted-pipeline/');
});
