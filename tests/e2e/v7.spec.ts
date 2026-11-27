// v7 Field Notes: visual hierarchy, hand-made ghost poses, narrow reflow and recording mode.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openDisclosure } from './helpers';

const run = (page: Page) => page.locator('#controls-mount button.primary');
async function serious(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
}

async function loadExample(page: Page, id: string) {
  await page.locator('#example-select').selectOption(id);
  await page.getByRole('button', { name: 'Load example' }).click();
}

test('Field Notes uses paper and ink hierarchy, with Run as the only filled primary action', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'light');
  const tokens = await page.locator('html').evaluate((el) => {
    const s = getComputedStyle(el);
    return { bg: s.getPropertyValue('--bg').trim(), text: s.getPropertyValue('--text').trim(), accent: s.getPropertyValue('--accent').trim() };
  });
  expect(tokens).toEqual({ bg: '#f5f1e8', text: '#18212a', accent: '#a82f24' });
  await expect(page.locator('button.primary')).toHaveCount(1);
  await expect(run(page)).toHaveText('Run');
  expect(await page.locator('main > .panel').first().evaluate((el) => getComputedStyle(el).borderRadius)).toBe('0px');
  expect(await page.locator('body').innerText()).not.toContain('👻');
});

test('the timeline and cache draw the shared ghost in event-specific poses', async ({ page }) => {
  await page.goto('./');
  await run(page).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  await expect(page.locator('.timeline .ghost-pose-stall').first()).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.timeline .ghost-pose-flush').first()).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.timeline .ghost-button').first()).toContainText(/stall|flush/i);

  await page.reload();
  await loadExample(page, 'load-use');
  await run(page).click();
  await expect(page.locator('.timeline .ghost-pose-load-use').first()).toBeVisible();

  await page.reload();
  await loadExample(page, 'array-copy');
  await openDisclosure(page, 'cache');
  await page.locator('#cache-enable').check();
  await run(page).click();
  await expect(page.locator('.cache-misses .ghost-pose-cache-miss').first()).toBeVisible();
});

test('375 px keeps page reflow, touch targets and a locally scrolling timeline', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  await run(page).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const timeline = await page.locator('.timeline-wrap').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(timeline.scroll).toBeGreaterThan(timeline.client);
  const small = await page.locator('button:visible, summary:visible').evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { text: (el.textContent ?? '').trim(), width: r.width, height: r.height };
  }).filter((x) => x.width < 24 || x.height < 24));
  expect(small).toEqual([]);
});

test('recording mode keeps the Field Notes hero and stays accessible', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./?record=1');
  await run(page).click();
  await expect(page.locator('#result-card')).toContainText('19 ghosts: 10 branch stalls, 9 flushes.');
  await expect(page.locator('table.timeline')).toBeVisible();
  await expect(page.locator('.timeline .ghost-sprite').first()).toBeInViewport();
  await expect(page.locator('#tour-button')).toBeVisible();
  expect(await serious(page)).toEqual([]);
});
