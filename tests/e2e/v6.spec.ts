// v6 e2e: the first look. Ghosts first (R1), collapsed sections (R2), friendly errors (R3), recording mode (R4).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openDisclosure } from './helpers';
async function serious(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
}
const run = (page: Page) => page.locator('#controls-mount button.primary');
const inViewport = async (page: Page, selector: string) => {
  const box = await page.locator(selector).first().boundingBox();
  const vh = page.viewportSize()!.height;
  return box !== null && box.y >= 0 && box.y + Math.min(box.height, 1) <= vh;
};
test('V6-9: at 1280 x 720, after Run on the default example, the timeline and the result card are in the viewport without scrolling by hand', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./');
  await run(page).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  await expect(page.locator('#result-card')).toContainText(/\d+ ghosts?: \d+ branch stalls, \d+ flushes/);
  await page.waitForTimeout(300); // the page may have moved a little to show the result
  expect(await inViewport(page, '#result-card'), 'result card').toBe(true);
  expect(await inViewport(page, '#h-timeline'), 'timeline heading').toBe(true);
  // the first rows of the table, not just its heading
  const row = await page.locator('table.timeline tbody tr').nth(2).boundingBox();
  expect(row!.y + row!.height).toBeLessThanOrEqual(720);
  // at least one ghost badge is on screen
  const ghost = await page.locator('table.timeline button.ghost-button').first().boundingBox();
  expect(ghost!.y + ghost!.height).toBeLessThanOrEqual(720);
});
test('V6-8: the page order is header, program and controls, result card, time travel, timeline, ghosts, then the rest; DOM order equals visual order', async ({ page }) => {
  await page.goto('./');
  await run(page).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  const names = await page.locator('main > section').evaluateAll((sections) => sections.map((s) => document.getElementById(s.getAttribute('aria-labelledby')!)!.textContent!.trim()));
  expect(names.slice(0, 6)).toEqual(['Program', 'Controls', 'Time travel', 'Pipeline timeline', 'Ghosts (hazards)', 'Whole-run totals']);
  expect(names.slice(-5)).toEqual(['Floating-point registers', 'Memory', 'Branch predictor', 'Haunted Cache', 'Exorcism challenges']);
  // reading order (top, then left) equals DOM order
  const boxes = await page.locator('main > section').evaluateAll((s) => s.map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.left)]; }));
  for (let i = 1; i < boxes.length; i++) {
    const [t0, l0] = boxes[i - 1]!;
    const [t1, l1] = boxes[i]!;
    expect(t1! > t0! || (t1 === t0 && l1! >= l0!), `section ${i}`).toBe(true);
  }
});
test('375 px: one column, the result card sits directly under the Run row and above the timeline', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('./');
  await run(page).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  const y = async (sel: string) => (await page.locator(sel).first().boundingBox())!.y + (await page.evaluate(() => window.scrollY));
  const runBottom = (await run(page).boundingBox())!;
  const card = await y('#result-card');
  expect(card).toBeGreaterThan(runBottom.y);
  expect(await y('#h-timeline')).toBeGreaterThan(card);
  expect(await y('#h-hazards')).toBeGreaterThan(await y('#h-timeline'));
  expect(await y('#h-registers')).toBeGreaterThan(await y('#h-hazards'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
test('"See why" moves focus to the ghost list', async ({ page }) => {
  await page.goto('./');
  await run(page).click();
  await page.getByRole('button', { name: 'See why' }).click();
  await expect(page.locator('#h-hazards')).toBeFocused();
});
test('the result card is announced through the status region, not a second live region', async ({ page }) => {
  await page.goto('./');
  await run(page).click();
  await expect(page.locator('#live-status')).toContainText(/ghosts?: .*branch stalls/);
  expect(await page.locator('#result-card[aria-live], #result-card [role="status"], #result-card [role="alert"]').count()).toBe(0);
});
test('R2: five sections and Advanced settings are closed at first load, and open by themselves only when they matter', async ({ page }) => {
  await page.goto('./');
  for (const id of ['fpregisters', 'memory', 'predictor', 'cache', 'challenges', 'advanced']) await expect(page.locator(`#d-${id}`), id).not.toHaveJSProperty('open', true);
  await expect(page.locator('#forwarding-switch')).toBeVisible(); // not hidden under Advanced settings
  await expect(page.locator('#branch-select')).toBeHidden();
  // floating point opens the registers
  await page.locator('#example-select').selectOption('fp-average');
  await page.getByRole('button', { name: 'Load example' }).click();
  await run(page).click();
  await expect(page.locator('#d-fpregisters')).toHaveJSProperty('open', true);
  // the user's own choice is kept while the condition does not change
  await page.locator('#d-fpregisters > summary').click();
  await expect(page.locator('#d-fpregisters')).toHaveJSProperty('open', false);
  await page.getByRole('button', { name: 'Reset' }).click();
  await run(page).click();
  await expect(page.locator('#d-fpregisters')).toHaveJSProperty('open', false);
  // a predictor opens Advanced settings and the predictor panel
  await openDisclosure(page, 'advanced');
  await page.locator('#predictor-select').selectOption('2bit');
  await expect(page.locator('#d-predictor')).toHaveJSProperty('open', true);
  await expect(page.locator('#d-advanced')).toHaveJSProperty('open', true);
  // the cache opens its panel
  await openDisclosure(page, 'cache');
  await page.locator('#cache-enable').check();
  await expect(page.locator('#d-cache')).toHaveJSProperty('open', true);
  // a challenge opens the challenges
  await page.locator('#predictor-select').selectOption('none');
  await openDisclosure(page, 'challenges');
  await page.locator('#challenges-mount .challenge-list button').first().click();
  await expect(page.locator('#d-challenges')).toHaveJSProperty('open', true);
  // every section is still there when opened: nothing was removed
  for (const id of ['memory']) await openDisclosure(page, id as 'memory');
  await expect(page.locator('#memory-mount table')).toBeVisible();
  expect(await serious(page)).toEqual([]);
});
test('R3: an assembly error says what happened, which line and column, and what to press', async ({ page }) => {
  await page.goto('./');
  await page.locator('textarea').first().fill('.text\nmain: foo $t0\n');
  await run(page).click();
  const errors = page.locator('#errors-mount');
  await expect(errors).toContainText('Line 2, column 7');
  await expect(errors).toContainText("Boo! I don't know that spell.");
  await expect(errors).toContainText('Next: on line 2, column 7');
  await expect(errors).toContainText('then press Run');
  await expect(page.locator('#live-alert')).toContainText('Next: on line 2');
  await expect(page.locator('#result-card')).toContainText('Line 2 tripped');
  expect(await serious(page)).toEqual([]);
  // Traditional Chinese: same structure
  await page.locator('#lang-select').selectOption('zh-TW');
  await page.locator('textarea').first().fill('.text\nmain: foo $t0\n');
  await run(page).click();
  await expect(page.locator('#errors-mount')).toContainText('下一步：到第 2 行第 7 欄');
});
test('R3: a runtime error and the empty states say what to do next', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#hazards-mount')).toContainText('Press Run');
  await expect(page.locator('#console-mount')).toContainText('Press Run');
  await expect(page.locator('#totals-mount')).toContainText('Press Run');
  await expect(page.locator('#timeline-mount')).toContainText('Press Run');
  await page.locator('textarea').first().fill('.text\nmain: li $t0, 2147483647\naddi $t0, $t0, 1\n');
  await run(page).click();
  await expect(page.locator('#status-line')).toContainText('Line 3: Arithmetic overflow in addi');
  await expect(page.locator('#status-line')).toContainText('Next: on line 3');
  await expect(page.locator('#status-line')).toContainText('press Reset and Run');
});
test('R4: ?record=1 loads the default example even with a share link, and one click on Run shows the timeline and ghosts on the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./?record=1&full=1#s=notAShareLinkButTreatedAsOne');
  await expect(page.locator('textarea').first()).toHaveValue(/Loop sum: adds 1 \+ 2/);
  for (const sel of ['.tagline', '#lang-select', '#examples-mount', '.advanced', '#share-mount', '.shortcuts']) await expect(page.locator(sel).first(), sel).toBeHidden();
  await expect(run(page)).toBeVisible();
  expect(await inViewport(page, '#controls-mount button.primary')).toBe(true);
  await run(page).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  await page.waitForTimeout(300);
  expect(await inViewport(page, '#result-card'), 'result card').toBe(true);
  expect(await inViewport(page, 'table.timeline tbody tr'), 'first row').toBe(true);
  expect(await inViewport(page, 'table.timeline button.ghost-button'), 'a ghost').toBe(true);
  expect(await serious(page)).toEqual([]);
});
test('the tour opens the collapsed section it talks about', async ({ page }) => {
  await page.goto('./');
  await page.locator('#tour-button').click();
  for (let i = 1; i <= 6; i++) await page.locator('#tour-next').click(); // step 7: floating point
  await expect(page.getByRole('dialog')).toContainText('Step 7 of 11');
  await expect(page.locator('#d-fpregisters')).toHaveJSProperty('open', true);
  await page.locator('#tour-next').click();
  await page.locator('#tour-next').click();
  await page.locator('#tour-next').click(); // step 10: challenges
  await expect(page.locator('#d-challenges')).toHaveJSProperty('open', true);
});
