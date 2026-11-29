// v5 R4 + v7 R5: every language is checked on first load, after Run, with the tour open,
// with a challenge loaded, and in recording mode with axe (zero serious or critical violations);
// 375 and 640 CSS px are also checked for page-level horizontal scroll and clipped control text.
// The language comes from ?lang=. Run the full matrix on GitHub or in the Codespace (tech.md).
import AxeBuilder from '@axe-core/playwright';
import { openDisclosure } from './helpers';
import { expect, test, type Page } from '@playwright/test';
interface Lang {
  code: string;
  htmlLang: string;
  native: string;
  /** Visible label of the tour button, to prove the page really is in that language. */
  tour: string;
}
const LANGS: readonly Lang[] = [
  { code: 'en', htmlLang: 'en', native: 'English', tour: 'Take the tour' },
  { code: 'zh-TW', htmlLang: 'zh-Hant', native: '繁體中文', tour: '開始導覽' },
  { code: 'zh-CN', htmlLang: 'zh-Hans', native: '简体中文', tour: '开始导览' },
  { code: 'ja', htmlLang: 'ja', native: '日本語', tour: 'ツアーを始める' },
  { code: 'ko', htmlLang: 'ko', native: '한국어', tour: '투어 시작' },
  { code: 'es', htmlLang: 'es', native: 'Español', tour: 'Hacer la visita guiada' },
  { code: 'vi', htmlLang: 'vi', native: 'Tiếng Việt', tour: 'Xem hướng dẫn' },
];
async function serious(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
}
const run = (page: Page) => page.locator('#controls-mount button.primary');
async function open(page: Page, lang: Lang) {
  await page.goto(`./?lang=${lang.code}`);
  await expect(page.locator('html')).toHaveAttribute('lang', lang.htmlLang);
  await expect(page.locator('#tour-button')).toHaveText(lang.tour);
}
async function runProgram(page: Page) {
  await run(page).click();
  await expect(page.locator('table.timeline')).toBeVisible();
}
/** Controls whose text is wider or taller than their box, or that reach past the viewport outside a scroll region. */
async function clippedControls(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    const sel = 'button, select, label, summary, a, legend, h1, h2, h3, [role="tab"], [role="switch"], .tour-card p';
    const scrolls = (el: Element): boolean => {
      for (let p = el.parentElement; p !== null; p = p.parentElement) {
        const o = getComputedStyle(p);
        if (/(auto|scroll)/.test(o.overflowX) && p.scrollWidth > p.clientWidth) return true;
      }
      return false;
    };
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest('table, .editor, .visually-hidden, .skip-link')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cs = getComputedStyle(el);
      const name = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''} "${(el.textContent ?? '').trim().slice(0, 30)}"`;
      if (el.scrollWidth > el.clientWidth + 1 && el.tagName !== 'SELECT') out.push(`${name}: wider than its box (${el.scrollWidth} > ${el.clientWidth})`);
      if (el.scrollHeight > el.clientHeight + 1 && el.tagName !== 'SELECT' && cs.overflowY !== 'visible') out.push(`${name}: taller than its box`);
      if (cs.textOverflow === 'ellipsis') out.push(`${name}: truncates with an ellipsis`);
      if (r.right > window.innerWidth + 1 && !scrolls(el)) out.push(`${name}: reaches past the viewport (${Math.round(r.right)} > ${window.innerWidth})`);
    }
    return out;
  });
}
const noPageScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
for (const lang of LANGS) {
  test.describe(`language ${lang.code}`, () => {
    test(`?lang= selects it: <html lang>, the switch shows the native name, the heading is there`, async ({ page }) => {
      await open(page, lang);
      await expect(page.locator('#lang-select')).toHaveValue(lang.code);
      await expect(page.locator('#lang-select option:checked')).toHaveText(lang.native);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('#h-editor')).toBeVisible();
    });
    test('axe: no serious or critical violations on first load, after Run, tour, challenge and recording mode', async ({ page }) => {
      test.slow();
      await open(page, lang);
      expect(await serious(page), 'first load').toEqual([]);
      await runProgram(page);
      expect(await serious(page), 'after Run').toEqual([]);
      await page.locator('#tour-button').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect(await serious(page), 'tour open').toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.locator('#tour-button')).toBeFocused();
      await openDisclosure(page, 'challenges');
      await page.locator('#challenges-mount .challenge-list button').first().click();
      await expect(page.locator('#h-challenge-active')).toBeVisible();
      expect(await serious(page), 'challenge loaded').toEqual([]);
      await page.goto(`./?record=1&full=1&lang=${lang.code}`);
      await expect(page.locator('html')).toHaveAttribute('lang', lang.htmlLang);
      await runProgram(page);
      expect(await serious(page), 'recording mode').toEqual([]);
    });
    for (const width of [375, 640]) {
      test(`${width} px: no page-level horizontal scroll and no clipped control text (first load, after Run, tour, challenge)`, async ({ page }) => {
        await page.setViewportSize({ width, height: width === 375 ? 800 : 480 });
        await open(page, lang);
        expect(await noPageScroll(page), 'first load: page scroll').toBe(true);
        expect(await clippedControls(page), 'first load').toEqual([]);
        await runProgram(page);
        expect(await noPageScroll(page), 'after Run: page scroll').toBe(true);
        expect(await clippedControls(page), 'after Run').toEqual([]);
        await page.locator('#tour-button').click();
        await expect(page.getByRole('dialog')).toBeVisible();
        expect(await noPageScroll(page), 'tour: page scroll').toBe(true);
        expect(await clippedControls(page), 'tour').toEqual([]);
        await page.keyboard.press('Escape');
        await openDisclosure(page, 'challenges');
      await page.locator('#challenges-mount .challenge-list button').first().click();
        await expect(page.locator('#h-challenge-active')).toBeVisible();
        expect(await noPageScroll(page), 'challenge: page scroll').toBe(true);
        expect(await clippedControls(page), 'challenge').toEqual([]);
      });
    }
  });
}
test('the switch stores the choice and a reload keeps it; ?lang= wins over the stored choice', async ({ page }) => {
  await page.goto('./');
  await page.locator('#lang-select').selectOption('ja');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await page.goto('./?lang=es');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.locator('#lang-select').selectOption('vi');
  await expect(page).toHaveURL(/lang=vi/);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
});
test('with no choice and no parameter, the browser language decides', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'ko-KR', baseURL: 'http://localhost:4173/haunted-pipeline/' });
  const page = await ctx.newPage();
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await ctx.close();
});
test('an unknown ?lang= value falls back to English', async ({ page }) => {
  await page.goto('./?lang=klingon');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
test('every option of the switch is written in its own language', async ({ page }) => {
  await page.goto('./');
  const options = await page.locator('#lang-select option').allTextContents();
  expect(options).toEqual(LANGS.map((l) => l.native));
  const langs = await page.locator('#lang-select option').evaluateAll((els) => els.map((e) => e.getAttribute('lang')));
  expect(langs).toEqual(LANGS.map((l) => l.htmlLang));
});
