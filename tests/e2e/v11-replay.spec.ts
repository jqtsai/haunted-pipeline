// v11 replay flow: time travel sits right above the timeline, stepping keeps the viewed column in the grid without
// moving the page, the tour frame is dashed with "Tour area", the viewed column is solid with "Viewing: cycle N".
import { expect, test, type Page } from '@playwright/test';
const run = (page: Page) => page.locator('#controls-mount button.primary');
for (const url of ['./', './?record=1&full=1']) {
  test(`${url}: controls, summary and the viewed column fit 1280 x 720 together, and stepping scrolls only the grid`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(url);
    await run(page).click();
    await expect(page.locator('table.timeline')).toBeVisible();
    // DOM order: time travel directly before the timeline, one set of controls.
    const order = await page.locator('main > section').evaluateAll((s) => s.map((x) => x.className));
    const tt = order.findIndex((c) => c.includes('panel-timetravel'));
    expect(order[tt + 1]).toContain('panel-timeline');
    await expect(page.locator('#tt-back')).toHaveCount(1);
    await page.locator('#tt-slider').fill('35');
    await expect(page.locator('#tt-now-chip')).toHaveText('Viewing: cycle 35');
    const pageY = await page.evaluate(() => window.scrollY);
    await page.locator('#tt-back').click();
    await page.locator('#tt-back').click();
    await expect(page.locator('#tl-now-chip')).toHaveText('Viewing: cycle 33');
    expect(await page.evaluate(() => window.scrollY)).toBe(pageY);
    for (const sel of ['#tt-back', '#tt-forward', '.tt-stages', '#tt-now-chip', '.timeline thead th.is-now']) {
      await expect(page.locator(sel).first(), sel).toBeInViewport({ ratio: 1 });
    }
    // The viewed column header is inside the grid's visible width.
    const inGrid = await page.locator('.timeline-wrap').evaluate((w) => {
      const th = w.querySelector('thead th.is-now')!.getBoundingClientRect();
      const r = w.getBoundingClientRect();
      return th.left >= r.left && th.right <= r.right;
    });
    expect(inGrid).toBe(true);
    const outline = await page.locator('.timeline thead th.is-now').evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).toBe('solid');
  });
}
test('tour: the time-travel step frames the panel with a dashed "Tour area" outline and the card leaves the controls free', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./');
  await page.getByRole('button', { name: 'Take the tour' }).click();
  for (let i = 0; i < 4; i++) await page.locator('#tour-next').click();
  await expect(page.locator('#tour-caption')).toHaveText(/^Press Back or Forward one cycle, then check the timeline's current column and the stage summary/);
  const hl = page.locator('.tour-highlight');
  await expect(hl).toHaveClass(/panel-timetravel/);
  expect(await hl.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('dashed');
  await expect(hl.locator('.tour-area-label')).toHaveText('Tour area');
  const card = (await page.locator('.tour-card').boundingBox())!;
  for (const sel of ['#tt-back', '#tt-forward', '.tt-stages', '#tt-now-chip']) {
    const b = (await page.locator(sel).boundingBox())!;
    expect(b.y + b.height, sel).toBeLessThanOrEqual(card.y);
  }
  await expect(page.locator('#tt-help')).toContainText('Press Back or Forward');
});
test('totals are labelled as whole-run statistics, apart from the viewed cycle', async ({ page }) => {
  await page.goto('./');
  await run(page).click();
  await expect(page.locator('#h-totals')).toHaveText('Whole-run totals');
  await expect(page.locator('.panel-totals dt').first()).toHaveText('Total cycles (whole run)');
});
test('375 px: the time-travel controls wrap, the grid scrolls inside, the page does not', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  await run(page).click();
  await page.locator('#tt-back').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect(await page.locator('.timeline-wrap').evaluate((w) => w.scrollWidth > w.clientWidth)).toBe(true);
});
