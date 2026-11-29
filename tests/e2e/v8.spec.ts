// v8 start view (.kiro/specs/haunted-pipeline-v8-start). These specs start without a stored choice, like a first
// visit; playwright.config.ts stores "full" for every other spec.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyze } from '../../src/ui/start/analysis';
// The expected numbers come from the same core the page runs, never from literals (requirement 3.5).
const START = readFileSync(fileURLToPath(new URL('../../src/examples/start-loop.s', import.meta.url)), 'utf8');
const result = analyze(START);
if (!result.ok) throw new Error(result.message);
const A = result.value;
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
const bottom = (page: Page, sel: string): Promise<number> => page.locator(sel).evaluate((el) => el.getBoundingClientRect().bottom);
const top = (page: Page, sel: string): Promise<number> => page.locator(sel).evaluate((el) => el.getBoundingClientRect().top);
test.describe('recording mode (requirement 5)', () => {
  test('?record=1 opens the start view even with a stored choice and a share link; Run fits the first screen', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('haunted-pipeline.view', 'full'));
    await page.goto('./?record=1#code=notARealPayload');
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

test.describe('first visit (requirements 1 to 3)', () => {
  test('shows the sentence, the 5 steps, 8 lines and one Run button, and none of the full simulator', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByRole('heading', { level: 2, name: 'See why your MIPS code makes the CPU wait.' })).toBeVisible();
    await expect(page.locator('.start-steps li')).toHaveCount(5);
    await expect(page.locator('.start-code li')).toHaveCount(8);
    await expect(page.getByRole('button')).toHaveText(['Take the tour', 'Run']);
    for (const sel of ['#editor-input', '#h-registers', '#h-controls', '#examples-mount', '#files-mount']) await expect(page.locator(sel)).toBeHidden();
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('contentinfo')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  });
  test('Run shows the simulator numbers, the 2 biggest ghosts with tagged lines, and the first pass', async ({ page }) => {
    await page.goto('./');
    await page.locator('#start-run').click();
    await expect(page.locator('#start-result')).toBeFocused();
    await expect(page.locator('.start-sentence')).toHaveText(`The loop ran ${A.loops} times and took ${A.on.cycles} cycles. ${A.on.ghosts} ghosts made the CPU wait.`);
    await expect(page.locator('#live-status')).toHaveText(`The loop ran ${A.loops} times and took ${A.on.cycles} cycles. ${A.on.ghosts} ghosts made the CPU wait.`);
    await expect(page.locator('.start-groups li')).toHaveCount(A.on.groups.length);
    for (const [i, g] of A.on.groups.entries()) {
      await expect(page.locator('.start-groups li').nth(i)).toContainText(`Line ${g.consumerLine === g.producerLine || g.kind === 'control' ? g.producerLine : g.consumerLine}`);
      await expect(page.locator('.start-code li').nth((g.kind === 'control' ? g.producerLine : g.consumerLine) - 1)).toContainText(`ghost ${i + 1}`);
    }
    await expect(page.locator('table.start-timeline tbody tr')).toHaveCount(A.pass.to - A.pass.from + 1);
    await expect(page.locator('table.start-timeline td.stage-stall').first()).toHaveText('stall');
    await expect(page.locator('table.start-timeline td.stage-flush').first()).toHaveText('flush');
  });
  test('Try this turns forwarding off with the simulator numbers, and back on', async ({ page }) => {
    await page.goto('./');
    await page.locator('#start-run').click();
    await page.locator('#start-try').click();
    await expect(page.locator('#start-try')).toBeFocused();
    await expect(page.locator('.start-try')).toContainText(`ghosts go from ${A.on.ghosts} to ${A.off.ghosts} and cycles from ${A.on.cycles} to ${A.off.cycles}`);
    await expect(page.locator('.start-try')).toContainText('Forwarding is a shortcut');
    await expect(page.locator('.start-result .start-sentence').first()).toContainText(`${A.off.cycles} cycles`);
    await page.locator('#start-try').click();
    await expect(page.locator('.start-try')).not.toContainText('Forwarding is a shortcut');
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
    await expect(page.locator('#start-title')).toHaveText('看看你的 MIPS 程式為什麼讓 CPU 等待。');
    await expect(page.locator('.start-sentence')).toContainText(String(A.on.cycles));
    await expect(page.locator('#lang-select')).toBeFocused();
  });
});
test.describe('tour (requirement 6)', () => {
  test('starts here: Next, Back and Esc work, focus enters and returns, the start view is put back', async ({ page }) => {
    await page.goto('./');
    await page.locator('#tour-button').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('#tour-next')).toBeFocused();
    await expect(page.locator('.tour-count')).toHaveText('Step 1 of 5');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#tour-title')).toHaveText('Press Run');
    await expect(page.locator('#start-result')).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#tour-title')).toHaveText('Five steps, like an assembly line');
    await page.locator('#tour-next').click();
    await page.locator('#tour-next').click();
    await page.locator('#tour-next').click();
    await expect(page.locator('#start-try')).toHaveText('Turn forwarding back on');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('#tour-button')).toBeFocused();
    await expect(page.locator('#start-result')).toHaveCount(0);
  });
  test('the last stop continues in the full simulator tour', async ({ page }) => {
    await page.goto('./');
    await page.locator('#tour-button').click();
    for (let i = 0; i < 4; i++) await page.locator('#tour-next').click();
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
  test.describe(`start view in ${lang.code} (requirement 4)`, () => {
    test('axe: 0 serious or critical before Run, after Run, forwarding off and with the tour open', async ({ page }) => {
      await page.goto(`./?lang=${lang.code}`);
      await expect(page.locator('html')).toHaveAttribute('lang', lang.htmlLang);
      expect(await serious(page), 'first load').toEqual([]);
      await page.locator('#start-run').click();
      for (const n of [A.loops, A.on.cycles, A.on.ghosts]) await expect(page.locator('.start-sentence')).toContainText(String(n));
      expect(await serious(page), 'after Run').toEqual([]);
      await page.locator('#start-try').click();
      for (const n of [A.on.ghosts, A.off.ghosts, A.on.cycles, A.off.cycles]) await expect(page.locator('.start-try')).toContainText(String(n));
      expect(await serious(page), 'forwarding off').toEqual([]);
      await page.locator('#tour-button').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect(await serious(page), 'tour open').toEqual([]);
    });
    test('375 px: no page scroll, all 8 lines fit, the first ghost is in view, axe clean', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`./?lang=${lang.code}`);
      expect(await noPageScroll(page), 'before Run').toBe(true);
      await page.locator('#start-run').click();
      expect(await noPageScroll(page), 'after Run').toBe(true);
      expect(await page.locator('.start-code').evaluate((el) => el.scrollWidth <= el.clientWidth), 'code fits').toBe(true);
      const inView = await page.locator('.start-scroll').evaluate((r) => {
        const c = r.querySelector('td.stage-stall')!.getBoundingClientRect();
        const box = r.getBoundingClientRect();
        return c.left >= box.left && c.right <= box.right;
      });
      expect(inView, 'first ghost in view').toBe(true);
      for (const b of await page.locator('.start button').all()) {
        const box = (await b.boundingBox())!;
        expect(Math.min(box.width, box.height), await b.textContent() ?? '').toBeGreaterThanOrEqual(24);
      }
      expect(await serious(page), '375 after Run').toEqual([]);
    });
  });
}
