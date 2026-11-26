// v3 R2.5: a keyboard-only run of the loop-sum example, the tour with the keyboard, and 200% zoom.
import { expect, test, type Page } from '@playwright/test';
async function tabTo(page: Page, name: RegExp, max = 80): Promise<void> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const label = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      return (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim();
    });
    if (name.test(label)) return;
  }
  throw new Error(`Tab never reached ${name}`);
}
test('keyboard only: run loop-sum and read the result', async ({ page }) => {
  await page.goto('./');
  // The loop sum example is loaded on first visit. No mouse from here on.
  await tabTo(page, /^Run/);
  await page.keyboard.press('Enter');
  await expect(page.locator('#live-status')).toContainText(/exited/i);
  await expect(page.locator('#console-mount')).toContainText('55');
  // Move into the timeline with Tab and walk it with the arrow keys.
  await tabTo(page, /^L\d+/);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const pos = await page.evaluate(() => (document.activeElement as HTMLElement).dataset['r'] + ':' + (document.activeElement as HTMLElement).dataset['c']);
  expect(pos).toBe('1:1');
});
test('keyboard only: Alt+R shortcut runs the program', async ({ page }) => {
  await page.goto('./');
  await page.keyboard.press('Alt+r');
  await expect(page.locator('#live-status')).toContainText(/exited/i);
});
test('tour: Next, Back, Esc and focus return', async ({ page }) => {
  await page.goto('./');
  const button = page.getByRole('button', { name: 'Take the tour' });
  await button.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Step 1 of 11');
  await page.keyboard.press('Enter'); // focus is on Next
  await expect(dialog).toContainText('Step 2 of 11');
  await expect(page.locator('#live-status')).toContainText('Step 2 of 11');
  await page.keyboard.press('ArrowRight');
  await expect(dialog).toContainText('Step 3 of 11');
  await page.keyboard.press('ArrowLeft');
  await expect(dialog).toContainText('Step 2 of 11');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
  await expect(page.locator('.tour-highlight')).toHaveCount(0);
});
test('tour: all 11 steps walk through and the user program comes back', async ({ page }) => {
  await page.goto('./');
  await page.locator('textarea').first().fill('li $v0, 10\nsyscall\n');
  await page.getByRole('button', { name: 'Take the tour' }).click();
  for (let i = 1; i < 11; i++) await page.locator('#tour-next').click();
  await expect(page.getByRole('dialog')).toContainText('Step 11 of 11');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('textarea').first()).toHaveValue('li $v0, 10\nsyscall\n');
});
test('tour card does not cover the highlighted panel at 1280x720', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Take the tour' }).click();
  for (let i = 0; i < 6; i++) {
    await expect(page.locator('.tour-highlight')).toHaveCount(1);
    const card = await page.locator('.tour-card').boundingBox();
    const panel = await page.locator('.tour-highlight').boundingBox();
    expect(card!.y + card!.height).toBeLessThanOrEqual(720);
    // the top of the panel is visible above the card
    expect(panel!.y).toBeLessThan(card!.y - 40);
    const size = await page.locator('#tour-caption').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size).toBeGreaterThanOrEqual(18);
    await page.locator('#tour-next').click();
  }
});
test('200% zoom at 1280 px (640 CSS px): no page-level horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('./');
  const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(await noScroll()).toBe(true);
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  expect(await noScroll()).toBe(true);
  await page.getByRole('button', { name: 'Take the tour' }).click();
  expect(await noScroll()).toBe(true);
});
test('timeline cycle columns have equal width', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  const widths = await page.locator('table.timeline thead th').evaluateAll((ths) => ths.slice(1).map((t) => Math.round(t.getBoundingClientRect().width * 10) / 10));
  expect(widths.length).toBeGreaterThan(10);
  expect(new Set(widths).size).toBe(1);
});
