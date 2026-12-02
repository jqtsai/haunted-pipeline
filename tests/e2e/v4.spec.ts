// v4 e2e: time travel (R1) and the later v4 panels. axe 0 serious/critical in English and Chinese,
// keyboard operation without document-level single-key shortcuts, and no horizontal scroll at 375 px.
import AxeBuilder from '@axe-core/playwright';
import { openDisclosure } from './helpers';
import { expect, test, type Page } from '@playwright/test';
async function serious(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
}
const noHScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
async function runLoopSum(page: Page, run = /^Run/) {
  await page.getByRole('button', { name: run }).click();
  await expect(page.locator('#console-output')).toContainText('55');
  await expect(page.locator('table.timeline')).toBeVisible();
}

test('time travel: keyboard steps back and forward, panels show that cycle', async ({ page }) => {
  await page.goto('./');
  await runLoopSum(page);
  const slider = page.locator('#tt-slider');
  const total = Number(await slider.getAttribute('max'));
  expect(total).toBeGreaterThan(10);
  await expect(slider).toHaveValue(String(total));
  // Home on a button of the group goes to cycle 0: the reset state, empty console.
  await page.locator('#tt-end').focus();
  await page.locator('#tt-back').focus();
  await page.keyboard.press('Home');
  await expect(slider).toHaveValue('0');
  await expect(page.locator('#console-output')).not.toContainText('55');
  await expect(page.locator('#live-status')).toContainText('Cycle 0 of');
  // Right arrow moves one cycle, and the timeline marks the column.
  await page.locator('#tt-forward').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveValue('2');
  await expect(page.locator('table.timeline thead th[aria-current="step"]')).toHaveText('2');
  // End goes back to the last cycle: the console shows the output again.
  await page.keyboard.press('End');
  await expect(slider).toHaveValue(String(total));
  await expect(page.locator('#console-output')).toContainText('55');
  // The slider itself: Left moves back one.
  await slider.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(slider).toHaveValue(String(total - 1));
  // Go to cycle
  await page.locator('#tt-number').fill('5');
  await page.locator('#tt-number').press('Enter');
  await expect(slider).toHaveValue('5');
  await expect(page.locator('#tt-position')).toContainText('Viewing cycle 5');
  // A single key outside the group does nothing (no document-level shortcut).
  await page.locator('h1').click();
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveValue('5');
  // Back to live
  await page.locator('#tt-live').click();
  await expect(slider).toHaveValue(String(total));
});

test('time travel: no serious or critical axe violations at an earlier cycle (English and Chinese), no scroll at 375 px', async ({ page }) => {
  await page.goto('./');
  await runLoopSum(page);
  await page.locator('#tt-number').fill('12');
  await page.locator('#tt-number').press('Enter');
  await expect(page.locator('#tt-position')).toContainText('Viewing cycle 12');
  expect(await serious(page)).toEqual([]);
  await page.locator('#lang-select').selectOption('zh-TW');
  await runLoopSum(page, /^執行$/);
  await page.locator('#tt-start').click();
  await expect(page.locator('#tt-position')).toContainText('正在檢視第 0 個週期');
  expect(await serious(page)).toEqual([]);
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await noHScroll(page)).toBe(true);
});

test('floating point: the moving-average program runs in the page and the FP panel shows hex, float and double', async ({ page }) => {
  // Two full axe scans of a 200-row timeline page: about 50 s alone, more with 4 parallel workers.
  test.slow();
  const { readFileSync } = await import('node:fs');
  const src = readFileSync('tests/fixtures/fp-smooth.s', 'utf8');
  await page.goto('./');
  await page.locator('textarea').first().fill(src);
  // Reference in IEEE doubles, same order as the program: ((0 + 0.25 a) + 0.5 b) + 0.25 c.
  const want = String(((0 + 0.25 * 1.1) + 0.5 * 2.3) + 0.25 * 3.7);
  expect(want).toBe('2.3499999999999996');
  await page.locator('#syscall-input').fill('3 1.1 2.3 3.7');
  await page.locator('#syscall-input').press('Enter');
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.locator('#console-output')).toContainText(want);
  const panel = page.locator('#fpregisters-mount');
  await expect(panel.locator('tr', { hasText: '$f12' }).first()).toContainText(want);
  await expect(panel).toContainText('Condition flags');
  expect(await serious(page)).toEqual([]);
  await page.locator('#lang-select').selectOption('zh-TW');
  await expect(page.locator('#h-fpregisters')).toHaveText('浮點暫存器');
  await page.locator('#syscall-input').fill('2.5');
  await expect(page.locator('#syscall-input')).toHaveValue('2.5');
  expect(await serious(page)).toEqual([]);
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await noHScroll(page)).toBe(true);
});

test('MARS compatibility: delayed branching switch and a line of text for syscall 8', async ({ page }) => {
  await page.goto('./');
  const prog = `.data\nbuf: .space 32\n.text\nmain: la $a0, buf\nli $a1, 32\nli $v0, 8\nsyscall\nla $a0, buf\nli $v0, 4\nsyscall\nli $t0, 0\nj next\naddiu $t0, $t0, 7\nnext: move $a0, $t0\nli $v0, 1\nsyscall\nli $v0, 10\nsyscall`;
  await page.locator('textarea').first().fill(prog);
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.locator('#syscall-input-help')).toContainText('line of text');
  await page.locator('#syscall-input').fill('boo hoo');
  await page.locator('#syscall-input').press('Enter');
  await expect(page.locator('#console-output')).toContainText('boo hoo\n0');
  // Delayed branching: the slot after `j next` runs, so 7 is printed.
  await openDisclosure(page, 'advanced');
  await page.getByLabel('Delayed branching').check();
  await expect(page.locator('#live-status')).toContainText('Delayed branching is on');
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.locator('#syscall-input-help')).toContainText('line of text');
  await page.locator('#syscall-input').fill('x');
  await page.locator('#syscall-input').press('Enter');
  await expect(page.locator('#console-output')).toContainText('x\n7');
  expect(await serious(page)).toEqual([]);
  await page.locator('#lang-select').selectOption('zh-TW');
  await expect(page.getByLabel('延遲分支')).toBeChecked();
  expect(await serious(page)).toEqual([]);
});

test('Haunted Cache: a level, miss ghosts with reasons, the sets at an earlier cycle, the challenge check', async ({ page }) => {
  await page.goto('./');
  await openDisclosure(page, 'cache');
  const panel = page.locator('#cache-mount');
  await expect(panel.locator('#cache-ways')).toBeHidden(); // off by default
  await panel.getByRole('button', { name: 'Load Cache level 2: Copy an array' }).click();
  await expect(page.getByLabel('Simulate a data cache')).toBeChecked();
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.locator('#console-output')).toContainText('136');
  await expect(panel.locator('.cache-misses')).toContainText('Conflict miss');
  await expect(panel.locator('.cache-stats')).toContainText('24 conflict');
  await panel.getByRole('button', { name: 'Check my solution' }).click();
  await expect(panel.locator('.challenge-result')).toContainText('over the target of 12');
  // axe runs here, on the live (last) timeline page. Moving to cycle 8 shows page 1, a 200-row page of about
  // 220 cycle columns (55,000 DOM nodes), where axe runs out of memory in headless Chromium and the page
  // crashes. axe at an earlier cycle is covered by the time-travel test. Recorded in docs/acceptance.md.
  expect(await serious(page)).toEqual([]);
  await page.locator('#tt-number').fill('8');
  await page.locator('#tt-number').press('Enter');
  await expect(panel.locator('#cache-at')).toContainText('cycle 8');
  // Changing a setting recomputes the cache, not the cycles.
  const cycles = await page.locator('#totals-mount').innerText();
  await panel.locator('#cache-ways').selectOption('2');
  await expect(panel.locator('.cache-stats')).not.toContainText('24 conflict');
  expect(await page.locator('#totals-mount').innerText()).toBe(cycles);
  await page.locator('#lang-select').selectOption('zh-TW');
  await expect(page.locator('#h-cache')).toHaveText('鬧鬼快取');
  await page.getByRole('button', { name: /^執行$/ }).click();
  await expect(panel.locator('.cache-misses')).toContainText('失誤');
  expect(await serious(page)).toEqual([]);
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await noHScroll(page)).toBe(true);
});

test('branch prediction: 2-bit counters turn flushes into fewer mispredict ghosts; the table follows time travel', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.locator('#console-output')).toContainText('55');
  const before = await page.locator('.hazard-list').innerText();
  await openDisclosure(page, 'advanced');
  expect(before).toContain('FLUSH');
  await page.locator('#predictor-select').selectOption('2bit');
  await expect(page.locator('#live-status')).toContainText('Branch predictor: 2-bit counters');
  await expect(page.locator('.hazard-list')).toContainText('MISPREDICT');
  await expect(page.locator('.hazard-list')).toContainText('was predicted');
  const panel = page.locator('#predictor-mount');
  await expect(panel.locator('#predictor-summary')).toContainText('wrong');
  // loop-sum: the loop branch ends strongly taken (3), then its final not-taken outcome leaves weakly taken (2).
  await expect(panel.locator('table')).toContainText('weakly taken (2)');
  await page.locator('#tt-start').click();
  await expect(panel.locator('#predictor-summary')).toContainText('By cycle 0: 0 predictions');
  await page.locator('#tt-live').click();
  expect(await serious(page)).toEqual([]);
  await page.locator('#lang-select').selectOption('zh-TW');
  await expect(page.locator('#predictor-select')).toHaveValue('2bit');
  await page.getByRole('button', { name: /^執行$/ }).click();
  await expect(page.locator('.hazard-list')).toContainText('分支預測錯誤');
  await expect(panel.locator('table')).toContainText('傾向會跳');
  expect(await serious(page)).toEqual([]);
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await noHScroll(page)).toBe(true);
});

test('recording mode: ?record=1 fixes 1280 x 720, 20 px text, hides non-essential UI, and stays accessible', async ({ page }) => {
  await page.goto('./?record=1&full=1'); // v8: ?record=1 alone records the start view
  await expect(page.locator('html')).toHaveClass(/record/);
  const size = await page.evaluate(() => ({ w: document.documentElement.getBoundingClientRect().width, h: document.documentElement.getBoundingClientRect().height, font: getComputedStyle(document.body).fontSize }));
  expect(size).toEqual({ w: 1280, h: 720, font: '20px' });
  for (const sel of ['#files-mount', '#share-mount', '#examples-mount', '#lang-mount', '.tagline', '.advanced', '.shortcuts', '.panel-challenges', '.site-footer']) await expect(page.locator(sel).first()).toBeHidden();
  await expect(page.getByRole('button', { name: /^Run/ })).toBeVisible();
  await expect(page.locator('#tour-button')).toBeVisible();
  expect(await serious(page)).toEqual([]);
  // Without the parameter nothing is hidden.
  await page.goto('./');
  await expect(page.locator('html')).not.toHaveClass(/record/);
  await expect(page.locator('#share-mount')).toBeVisible();
});

test('tour: the new v4 stops set up time travel, the predictor, floating point and the cache, and put everything back', async ({ page }) => {
  await page.goto('./');
  await page.locator('#tour-button').click();
  const dialog = page.getByRole('dialog');
  const next = page.locator('#tour-next');
  for (let i = 1; i < 5; i++) await next.click();
  await expect(dialog).toContainText('Step 5 of 11');
  await expect(page.locator('.panel-timetravel')).toHaveClass(/tour-highlight/);
  await expect(page.locator('#tt-position')).toContainText('Viewing cycle');
  await next.click();
  await expect(page.locator('#predictor-select')).toHaveValue('2bit');
  await expect(page.locator('.hazard-list')).toContainText('MISPREDICT');
  await next.click();
  await expect(page.locator('#console-output')).toContainText('2.875');
  await expect(page.locator('.panel-fpregisters')).toHaveClass(/tour-highlight/);
  await next.click();
  await expect(page.locator('#cache-mount .ghost-list')).toContainText('Conflict miss');
  await page.keyboard.press('Escape');
  await expect(page.locator('#tour-button')).toBeFocused();
  await expect(page.locator('#predictor-select')).toHaveValue('none');
  await expect(page.getByLabel('Simulate a data cache')).not.toBeChecked();
});
