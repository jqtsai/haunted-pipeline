// Start view (.kiro/specs/haunted-pipeline-v8-start, rewritten for the v9 plain page,
// .kiro/specs/haunted-pipeline-v9-plain-start). These specs start without a stored choice, like a first visit;
// playwright.config.ts stores "full" for every other spec.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { planFix } from '../../src/ui/start/view';
// The expected numbers come from the same core the page runs, never from literals (v8 requirement 3.5).
const START = readFileSync(fileURLToPath(new URL('../../src/examples/start-plain.s', import.meta.url)), 'utf8');
const plan = planFix(START);
if (!plan.ok) throw new Error(plan.message);
const BASE = plan.value.base;
const FIX = plan.value.fix!;
const LANGS = [
  { code: 'en', htmlLang: 'en' }, { code: 'zh-TW', htmlLang: 'zh-Hant' }, { code: 'zh-CN', htmlLang: 'zh-Hans' },
  { code: 'ja', htmlLang: 'ja' }, { code: 'ko', htmlLang: 'ko' }, { code: 'es', htmlLang: 'es' }, { code: 'vi', htmlLang: 'vi' },
] as const;
const noPageScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
test.use({ storageState: { cookies: [], origins: [] } });
async function serious(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}
// Code lines that wrap (their fragments sit on more than one line) or stick out of their list item.
const wrappedCode = (page: Page): Promise<number[]> => page.locator('.start-code code').evaluateAll((codes) => codes.flatMap((c, i) => {
  const tops = new Set([...c.getClientRects()].map((r) => Math.round(r.top)));
  return tops.size > 1 || c.getBoundingClientRect().right > c.parentElement!.getBoundingClientRect().right + 0.5 ? [i + 1] : [];
}));
// Elements that are not wholly inside the viewport.
const outsideViewport = (page: Page, sels: string[]): Promise<string[]> => page.evaluate((list) => list.filter((s) => {
  const b = document.querySelector(s)!.getBoundingClientRect();
  return b.top < 0 || b.left < 0 || b.bottom > innerHeight || b.right > innerWidth;
}), sels);
/**
 * v9 requirement 2.4: every tick of the timeline inside the region and the viewport with no scrolling, cell text at
 * least 12 px, and no cell or row label whose text spills out of its box.
 */
const timelineFit = (page: Page) => page.locator('.start-scroll').evaluate((region) => {
  const box = region.getBoundingClientRect();
  const heads = [...region.querySelectorAll('thead th')].map((th) => th.getBoundingClientRect());
  const cells = [...region.querySelectorAll<HTMLElement>('td, th')];
  return {
    ticks: heads.length - 1,
    regionWidth: Math.round(box.width),
    tableWidth: Math.round(region.querySelector('table')!.getBoundingClientRect().width),
    scrolls: region.scrollWidth > region.clientWidth + 1,
    outside: heads.filter((h) => h.left < box.left - 0.5 || h.right > box.right + 0.5 || h.right > innerWidth).length,
    small: cells.filter((c) => parseFloat(getComputedStyle(c).fontSize) < 12).length,
    spill: cells.filter((c) => c.scrollWidth > c.clientWidth + 0.5).map((c) => c.textContent ?? ''),
  };
});
// Is the selected cell visible inside the region, to the right of the sticky first column?
const cellInView = (page: Page, sel: string) => page.locator('.start-scroll').evaluate((region, s) => {
  const cell = region.querySelector(s)!.getBoundingClientRect();
  const box = region.getBoundingClientRect();
  const label = region.querySelector('tbody th[scope="row"]')!.getBoundingClientRect();
  return cell.left >= label.right - 0.5 && cell.right <= box.right + 0.5 && cell.left >= 0 && cell.right <= innerWidth;
}, sel);
test.describe('layout after Run', () => {
  for (const [w, hgt] of [[375, 812], [800, 600], [1023, 700]] as const) {
    test(`${w} x ${hgt}: the first ghost is on the first screen, and after the move the moved line's cells are`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: hgt });
      await page.goto('./');
      await page.locator('#start-run').click();
      await expect(page.locator('#start-result')).toBeFocused();
      const vertical = await page.locator('td.stage-stall').first().evaluate((c) => { const b = c.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; });
      expect(vertical, 'ghost cell on the first screen').toBe(true);
      expect(await cellInView(page, 'td.stage-stall'), 'ghost cell in the region').toBe(true);
      await page.locator('#start-fix').click();
      expect(await cellInView(page, 'th.is-moved-row ~ td[class*="stage-"]'), 'moved line in the region').toBe(true);
      expect(await noPageScroll(page)).toBe(true);
    });
  }
  for (const record of [false, true]) {
    test(`1280 x 720${record ? ' recording' : ''}: no code line wraps, before and after the move`, async ({ page }) => {
      await page.goto(record ? './?record=1' : './');
      await page.locator('#start-run').click();
      expect(await wrappedCode(page), 'after Run').toEqual([]);
      await page.locator('#start-fix').click();
      expect(await wrappedCode(page), 'after the move').toEqual([]);
    });
  }
});
test.describe('recording mode (v8 requirement 5)', () => {
  test('?record=1 opens the start view even with a stored choice and a share link; the frame holds the result', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('haunted-pipeline.view', 'full'));
    await page.goto('./?record=1#code=notARealPayload');
    await expect(page.locator('html')).toHaveClass(/record/);
    await expect(page.locator('#start-run')).toBeVisible();
    await expect(page.locator('#main')).toBeHidden();
    expect(await outsideViewport(page, ['#start-run'])).toEqual([]);
    await page.locator('#start-run').click();
    expect(await outsideViewport(page, ['.start-sentence', '.start-wait', 'table.start-timeline', '#start-fix', '#start-open', '.start-code li.is-ghost'])).toEqual([]);
    await page.locator('#start-fix').click();
    expect(await outsideViewport(page, ['.start-sentence', '.start-wait', 'table.start-timeline', '#start-fix', '#start-open', '.start-code li:first-child'])).toEqual([]);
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
test.describe('first visit', () => {
  test('shows the title, the 5 stations, the ghost line, the code and one Run button, and none of the full simulator', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByRole('heading', { level: 2, name: 'See where your program makes the computer wait.' })).toBeVisible();
    await expect(page.locator('.start-station')).toHaveCount(5);
    await expect(page.locator('.start-ghost-intro')).toBeVisible();
    await expect(page.locator('.start-code li')).toHaveCount(START.replace(/\n+$/, '').split('\n').length);
    await expect(page.getByRole('button')).toHaveText(['Take the tour', 'Run']);
    for (const sel of ['#editor-input', '#h-registers', '#h-controls', '#examples-mount', '#files-mount']) await expect(page.locator(sel)).toBeHidden();
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('contentinfo')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  });
  test('Run, the move and Put it back show the simulator numbers of both orders', async ({ page }) => {
    await page.goto('./');
    await page.locator('#start-run').click();
    await expect(page.locator('.start-sentence')).toContainText(`This program took ${BASE.on.cycles} ticks`);
    await expect(page.locator('#live-status')).toContainText(`This program took ${BASE.on.cycles} ticks`);
    await expect(page.locator('table.start-timeline thead th')).toHaveCount(BASE.on.cycles + 1);
    await expect(page.locator('td.is-held > [aria-hidden="true"]')).toHaveText(Array(BASE.on.ghosts).fill('in line') as string[]);
    await page.locator('#start-fix').click();
    await expect(page.locator('#start-fix')).toBeFocused();
    await expect(page.locator('.start-sentence')).toHaveText(`${BASE.on.cycles} ticks became ${FIX.after.on.cycles}. The ghost is gone.`);
    await expect(page.locator('table.start-timeline thead th')).toHaveCount(FIX.after.on.cycles + 1);
    await expect(page.locator('.start-moved')).toHaveCount(2);
    await page.locator('#start-fix').click();
    await expect(page.locator('.start-sentence')).toContainText(`This program took ${BASE.on.cycles} ticks`);
    await expect(page.locator('.start-moved')).toHaveCount(0);
  });
  test('Open the full simulator carries the program, is remembered, and the back link returns', async ({ page }) => {
    await page.goto('./');
    await page.locator('#start-run').click();
    await page.locator('#start-open').click();
    await expect(page.locator('#editor-input')).toBeFocused();
    await expect(page.locator('#editor-input')).toHaveValue(START);
    await expect(page.locator('#start-main')).toHaveCount(0);
    await expect(page.getByRole('main')).toHaveCount(1);
    await page.reload();
    await expect(page.locator('#editor-input')).toBeVisible();
    await page.locator('#back-to-start').click();
    await expect(page.locator('#start-run')).toBeVisible();
    await expect(page).not.toHaveURL(/start=1/);
    await page.reload();
    await expect(page.locator('#start-run')).toBeVisible();
  });
  test('?full=1 and a share link open the full simulator', async ({ page }) => {
    await page.goto('./?full=1');
    await expect(page.locator('#editor-input')).toBeVisible();
    await page.goto('./#code=notARealPayload');
    await expect(page.locator('#editor-input')).toBeVisible();
    await expect(page.locator('#start-main')).toHaveCount(0);
  });
  test('the language switch changes the start view and <html lang> and keeps the run', async ({ page }) => {
    await page.goto('./');
    await page.locator('#start-run').click();
    await page.locator('#lang-select').selectOption('zh-TW');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
    await expect(page.locator('#start-title')).toHaveText('看看你的程式在哪裡白等');
    await expect(page.locator('.start-sentence')).toContainText(String(BASE.on.cycles));
    await expect(page.locator('#lang-select')).toBeFocused();
  });
});
test.describe('tour (v8 requirement 6, v9 requirement 5)', () => {
  test('starts here: Next, Back and Esc work, focus enters and returns, the start view is put back', async ({ page }) => {
    await page.goto('./');
    await page.locator('#tour-button').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('#tour-next')).toBeFocused();
    await expect(page.locator('.tour-count')).toHaveText('Step 1 of 6');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#tour-title')).toHaveText('Press Run');
    await expect(page.locator('#start-result')).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#tour-title')).toHaveText('Five stations');
    await page.locator('#tour-next').click();
    await page.locator('#tour-next').click();
    await page.locator('#tour-next').click();
    await expect(page.locator('#tour-title')).toHaveText('Move a line');
    await expect(page.locator('#start-fix')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('#tour-button')).toBeFocused();
    await expect(page.locator('#start-result')).toHaveCount(0);
  });
  test('the last stop continues in the full simulator tour', async ({ page }) => {
    await page.goto('./');
    await page.locator('#tour-button').click();
    for (let i = 0; i < 5; i++) await page.locator('#tour-next').click();
    await expect(page.locator('#tour-next')).toHaveText('Continue the tour in the full simulator');
    await page.locator('#tour-next').click();
    await expect(page.locator('#start-main')).toHaveCount(0);
    await expect(page.locator('.tour-count')).toHaveText('Step 1 of 11');
    await expect(page.locator('#tour-next')).toBeFocused();
    // The full tour's first stop loads its own example; closing it puts the start program back.
    await page.keyboard.press('Escape');
    await expect(page.locator('#tour-button')).toBeFocused();
    await expect(page.locator('#editor-input')).toHaveValue(START);
  });
});
for (const lang of LANGS) {
  test.describe(`start view in ${lang.code}`, () => {
    test('axe: 0 serious or critical before Run, after Run, after the move and with the tour open', async ({ page }) => {
      await page.goto(`./?lang=${lang.code}`);
      await expect(page.locator('html')).toHaveAttribute('lang', lang.htmlLang);
      expect(await serious(page), 'first load').toEqual([]);
      await page.locator('#start-run').click();
      await expect(page.locator('.start-sentence')).toContainText(String(BASE.on.cycles));
      expect(await serious(page), 'after Run').toEqual([]);
      await page.locator('#start-fix').click();
      for (const n of [BASE.on.cycles, FIX.after.on.cycles]) await expect(page.locator('.start-sentence')).toContainText(String(n));
      expect(await serious(page), 'after the move').toEqual([]);
      await page.locator('#tour-button').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect(await serious(page), 'tour open').toEqual([]);
    });
    for (const record of [false, true]) {
      test(`1280 x 720${record ? ' recording' : ''}: every tick visible without scrolling, before and after the move`, async ({ page }) => {
        await page.goto(`./?lang=${lang.code}${record ? '&record=1' : ''}`);
        await page.locator('#start-run').click();
        const before = await timelineFit(page);
        expect(before.ticks).toBe(BASE.on.cycles);
        expect(before, 'after Run').toMatchObject({ scrolls: false, outside: 0, small: 0, spill: [] });
        await page.locator('#start-fix').click();
        const after = await timelineFit(page);
        expect(after.ticks).toBe(FIX.after.on.cycles);
        expect(after, 'after the move').toMatchObject({ scrolls: false, outside: 0, small: 0, spill: [] });
        expect(await wrappedCode(page)).toEqual([]);
      });
    }
    test('375 px: no page scroll, the code fits, the first ghost and the moved line are in view, axe clean', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`./?lang=${lang.code}`);
      expect(await noPageScroll(page), 'before Run').toBe(true);
      await page.locator('#start-run').click();
      expect(await noPageScroll(page), 'after Run').toBe(true);
      expect(await page.locator('.start-code').evaluate((el) => el.scrollWidth <= el.clientWidth), 'code fits').toBe(true);
      expect(await cellInView(page, 'td.stage-stall'), 'first ghost in view').toBe(true);
      for (const b of await page.locator('.start button').all()) {
        const box = (await b.boundingBox())!;
        expect(Math.min(box.width, box.height), await b.textContent() ?? '').toBeGreaterThanOrEqual(24);
      }
      expect(await serious(page), '375 after Run').toEqual([]);
      await page.locator('#start-fix').click();
      expect(await cellInView(page, 'th.is-moved-row ~ td[class*="stage-"]'), 'moved line in view').toBe(true);
      expect(await noPageScroll(page), 'after the move').toBe(true);
    });
  });
}
