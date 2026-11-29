// v8 start view (.kiro/specs/haunted-pipeline-v8-start). These specs start without a stored choice, like a first
// visit; playwright.config.ts stores "full" for every other spec.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
test.use({ storageState: { cookies: [], origins: [] } });
async function serious(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}
const bottom = (page: Page, sel: string): Promise<number> => page.locator(sel).evaluate((el) => el.getBoundingClientRect().bottom);
const top = (page: Page, sel: string): Promise<number> => page.locator(sel).evaluate((el) => el.getBoundingClientRect().top);
test.describe('recording mode (requirement 5)', () => {
  test('?record=1 opens the start view even with a stored choice and a share link; Run fits the first screen', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('haunted-pipeline.view', 'full'));
    await page.goto('./?record=1#s=notAShareLinkButTreatedAsOne');
    await expect(page.locator('html')).toHaveClass(/record/);
    await expect(page.locator('#start-run')).toBeVisible();
    await expect(page.locator('#main')).toBeHidden();
    expect(await bottom(page, '#start-run')).toBeLessThanOrEqual(720);
    await page.locator('#start-run').click();
    for (const sel of ['.start-sentence', '.start-groups', 'table.start-timeline', '#start-try', '#start-open']) {
      expect(await top(page, sel), sel).toBeGreaterThanOrEqual(0);
      expect(await bottom(page, sel), sel).toBeLessThanOrEqual(720);
    }
    await expect(page.locator('.start-timeline td.stage-stall')).toBeVisible();
    expect(await serious(page)).toEqual([]);
  });
  test('opening the full simulator from a recording keeps the recording layout and stores nothing', async ({ page }) => {
    await page.goto('./?record=1');
    await page.locator('#start-run').click();
    await page.locator('#start-open').click();
    await expect(page.locator('#editor-input')).toBeFocused();
    await expect(page.locator('html')).toHaveClass(/record/);
    await expect(page.locator('#back-to-start')).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('haunted-pipeline.view'))).toBeNull();
  });
  test('?record=1&full=1 records the full simulator', async ({ page }) => {
    await page.goto('./?record=1&full=1');
    await expect(page.locator('#editor-input')).toBeVisible();
    await expect(page.locator('#start-main')).toHaveCount(0);
  });
});
