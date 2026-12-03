// v3 R8: the language switch. English by default, 繁體中文 on request, remembered in localStorage,
// <html lang> follows, and the accessibility rules hold in Chinese too.
import AxeBuilder from '@axe-core/playwright';
import { openDisclosure } from './helpers';
import { expect, test, type Page } from '@playwright/test';
async function serious(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
}
test('English is the default and <html lang> is en', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#lang-select')).toHaveValue('en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Haunted Pipeline');
});
test('switching to 繁體中文 translates the page, keeps the program, and survives a reload', async ({ page }) => {
  await page.goto('./');
  await page.locator('textarea').first().fill('li $v0, 10\nsyscall\n');
  await page.locator('#lang-select').selectOption('zh-TW');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
  await expect(page.locator('#h-editor')).toHaveText('程式');
  await expect(page.locator('#h-hazards')).toHaveText('幽靈（危障）');
  await expect(page.getByRole('button', { name: '執行', exact: true })).toBeVisible();
  await expect(page.locator('#tour-button')).toHaveText('開始導覽');
  await expect(page.locator('#live-status')).toContainText('已切換為繁體中文');
  await expect(page.locator('textarea').first()).toHaveValue('li $v0, 10\nsyscall\n');
  await expect(page.locator('#lang-select')).toBeFocused();
  expect(await page.evaluate(() => localStorage.getItem('haunted-pipeline.lang'))).toBe('zh-TW');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
  await expect(page.locator('#h-editor')).toHaveText('程式');
  await page.locator('#lang-select').selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#h-editor')).toHaveText('Program');
});
test('Chinese run: status, ghost sentences and mnemonics', async ({ page }) => {
  await page.goto('./');
  await page.locator('#lang-select').selectOption('zh-TW');
  await page.getByRole('button', { name: '執行', exact: true }).click();
  await expect(page.locator('#live-status')).toContainText('程式在執行');
  await expect(page.locator('#console-output')).toContainText('55');
  await expect(page.locator('.hazard-list')).toContainText('危障');
  await expect(page.locator('.hazard-list')).toContainText('分支');
  await expect(page.locator('table.timeline caption')).toContainText('管線時間線');
  // mnemonics and registers stay as they are
  await expect(page.locator('table.timeline')).toContainText('addi $t1, $t1, 1');
  await page.locator('#forwarding-switch').click();
  await expect(page.locator('#live-status')).toContainText('轉送已關閉');
});
test('Chinese: no serious or critical axe violations (first load, after Run, tour, challenge)', async ({ page }) => {
  // Five complete axe scans share this test's budget, which is too tight on low-resource CI.
  test.slow();
  await page.goto('./');
  await page.locator('#lang-select').selectOption('zh-TW');
  expect(await serious(page)).toEqual([]);
  await page.getByRole('button', { name: '執行', exact: true }).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  expect(await serious(page)).toEqual([]);
  await page.locator('#forwarding-switch').click();
  expect(await serious(page)).toEqual([]);
  await page.locator('#tour-button').click();
  await expect(page.getByRole('dialog')).toContainText('第 1 步，共 11 步');
  expect(await serious(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await openDisclosure(page, 'challenges');
  await page.locator('#challenges-mount .challenge-list button').first().click();
  await expect(page.locator('#h-challenge-active')).toContainText('第 1 關');
  expect(await serious(page)).toEqual([]);
});
test('Chinese tour: Next, Back, Esc and focus return', async ({ page }) => {
  await page.goto('./');
  await page.locator('#lang-select').selectOption('zh-TW');
  const button = page.locator('#tour-button');
  await button.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('第 1 步，共 11 步');
  await page.keyboard.press('Enter');
  await expect(dialog).toContainText('第 2 步，共 11 步');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
});
test('changing language with the tour open closes it and keeps the user program', async ({ page }) => {
  await page.goto('./');
  await page.locator('textarea').first().fill('li $v0, 10\nsyscall\n');
  await page.locator('#tour-button').click();
  await page.locator('#tour-next').click();
  await page.locator('#lang-select').selectOption('zh-TW');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('textarea').first()).toHaveValue('li $v0, 10\nsyscall\n');
});
test('Chinese layout: no page-level horizontal scroll at 640 CSS px (1280 px at 200%)', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('./');
  await page.locator('#lang-select').selectOption('zh-TW');
  await page.getByRole('button', { name: '執行', exact: true }).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
