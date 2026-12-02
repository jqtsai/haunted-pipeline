// Rooms (v10, .kiro/specs/haunted-pipeline-v10-rooms): the three rooms by mouse and by keyboard, the possessed
// sentence and the score tiles, the fixed height above the list, the fit in 1280 x 720, 375 px, Undo / Start over /
// language switch, the tour stop and axe in seven languages. Like v8.spec these start without a stored choice.
// Numbers come from the same core the page runs (src/ui/start/rooms.ts), not from literals, except the sentences
// the brief quotes.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { evaluate, goalOf, identityOrder, swapNeighbours } from '../../src/ui/start/rooms';
const LANGS = [
  { code: 'en', htmlLang: 'en' }, { code: 'zh-TW', htmlLang: 'zh-Hant' }, { code: 'zh-CN', htmlLang: 'zh-Hans' },
  { code: 'ja', htmlLang: 'ja' }, { code: 'ko', htmlLang: 'ko' }, { code: 'es', htmlLang: 'es' }, { code: 'vi', htmlLang: 'vi' },
] as const;
test.use({ storageState: { cookies: [], origins: [] } });
async function serious(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}
const radio = (page: Page, line: number) => page.locator(`.room-line[data-line="${line}"] input[type=radio]`);
const codes = (page: Page) => page.locator('.room-line code').allTextContents();
/** Room 1 to room 2 (and on to room 3) with the mouse, as a student would. */
async function toRoom(page: Page, room: 2 | 3, lang = 'en'): Promise<void> {
  await page.goto(`./?lang=${lang}`);
  await page.locator('#start-run').click();
  await page.locator('#start-fix').click();
  await page.locator('#start-next').click();
  if (room === 3) {
    await radio(page, 4).click();
    await page.locator('#room-down').click();
    await page.locator('#room-next').click();
  }
  await expect(page.locator('#room-h')).toBeVisible();
}
/** Moves the line at position `line` `times` steps. The radio is clicked once, then the one button. */
async function moveLine(page: Page, line: number, dir: 'up' | 'down', times = 1): Promise<void> {
  await radio(page, line).click();
  for (let i = 0; i < times; i++) await page.locator(dir === 'up' ? '#room-up' : '#room-down').click();
}
/** Keyboard only: Tab (or Shift+Tab) until the focused element matches. */
async function tabTo(page: Page, selector: string, back = false): Promise<void> {
  for (let i = 0; i < 80; i++) {
    if (await page.evaluate((s) => document.activeElement?.matches(s) === true, selector)) return;
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  }
  throw new Error(`Tab never reached ${selector}`);
}
/** The three scenes of a room: the moves that make it possessed and clear (positions, then direction and count). */
const SCENES = {
  2: { possessed: [6, 'up', 4], clear: [4, 'down', 1] },
  3: { possessed: [5, 'up', 1], clear: [6, 'up', 2] },
} as const;
const above = (page: Page) => page.evaluate(() => Math.round(document.querySelector('.room-pick-set')!.getBoundingClientRect().top - document.querySelector('#start-title')!.getBoundingClientRect().top));
const noSideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
test.describe('the rooms, mouse and keyboard', () => {
  test('room 1 to room 2 to room 3 to clear by mouse', async ({ page }) => {
    await toRoom(page, 2);
    await expect(page.locator('#room-h')).toHaveText('Room 2 of 3: Two ghosts');
    await expect(page.locator('#start-title')).toHaveText('A program can be fast and wrong.');
    await expect(page.locator('#start-run')).toHaveCount(0);
    await expect(page.locator('.start-line-card')).toHaveCount(0);
    await moveLine(page, 4, 'down');
    await expect(page.locator('#room-status .room-word')).toHaveText('Clear');
    await page.locator('#room-next').click();
    await expect(page.locator('#room-h')).toHaveText('Room 3 of 3: The trap');
    await expect(page.locator('#room-h')).toBeFocused();
    await moveLine(page, 6, 'up', 2);
    await expect(page.locator('#room-status .room-word')).toHaveText('Clear');
    await expect(page.locator('#start-open')).toHaveClass(/primary/);
  });
  test('room 1 to room 2 to room 3 to clear by keyboard only', async ({ page }) => {
    await page.goto('./?lang=en');
    await tabTo(page, '#start-run');
    await page.keyboard.press('Enter');
    await tabTo(page, '#start-fix');
    await page.keyboard.press('Enter');
    await tabTo(page, '#start-next');
    await page.keyboard.press('Enter');
    await expect(page.locator('#room-h')).toBeFocused();
    // Room 2: the radios are one group; the first Tab lands on line 2, the arrow keys choose line 4, Shift+Tab reaches the buttons.
    await tabTo(page, 'input[name=room-line]');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(radio(page, 4)).toBeChecked();
    await tabTo(page, '#room-down', true);
    await page.keyboard.press('Enter');
    await expect(page.locator('#room-down')).toBeFocused(); // focus stays on the pressed button
    await expect(page.locator('#room-status .room-word')).toHaveText('Clear');
    await tabTo(page, '#room-next');
    await page.keyboard.press('Enter');
    await expect(page.locator('#room-h')).toHaveText('Room 3 of 3: The trap');
    // Room 3: li $t4, 9 is line 6; Move up twice with the key; focus never leaves the button.
    await tabTo(page, 'input[name=room-line]');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
    await expect(radio(page, 6)).toBeChecked();
    await tabTo(page, '#room-up', true);
    await page.keyboard.press('Enter');
    await expect(page.locator('#room-up')).toBeFocused();
    await expect(page.locator('#room-status .room-word')).toHaveText('Haunted'); // one step is not enough in this room
    await page.keyboard.press('Space');
    await expect(page.locator('#room-up')).toBeFocused();
    await expect(page.locator('#room-status .room-word')).toHaveText('Clear');
    await expect(radio(page, 4)).toBeChecked();
    await tabTo(page, '#start-open');
    await expect(page.locator('#start-open')).toHaveClass(/primary/);
  });
  test('Move up pressed twice at the same coordinates moves li $t4 up twice and clears room 3', async ({ page }) => {
    await toRoom(page, 3);
    await radio(page, 6).click();
    const box = (await page.locator('#room-up').boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.click(x, y);
    expect((await page.locator('#room-up').boundingBox())!.y).toBe(box.y); // the button did not travel
    await page.mouse.click(x, y);
    expect((await codes(page))[3]).toBe('li $t4, 9');
    await expect(page.locator('#room-status .room-word')).toHaveText('Clear');
    await expect(radio(page, 4)).toBeChecked();
  });
  test('room 3: the possessed sentence and the three tiles say what went wrong', async ({ page }) => {
    await toRoom(page, 3);
    const start = evaluate(3, identityOrder(3));
    const goal = goalOf(3);
    await expect(page.locator('.room-tile')).toHaveText([`Ticks ${start.ticks}, goal ${goal.ticks}`, `Ghosts ${start.wasted}, goal ${goal.ghosts}`, 'Answer $t3 = 24']);
    await expect(page.locator('#room-status .room-careful')).toHaveText('Careful: the nearest line is not always the right one.');
    await moveLine(page, 5, 'up');
    const moved = evaluate(3, swapNeighbours(identityOrder(3), 4, -1)!);
    expect(moved.state).toBe('possessed');
    await expect(page.locator('#room-status .room-why')).toHaveText('Line 4 uses $t2, but $t2 is not ready until line 5. $t3 should be 24. Now it is 0.');
    await expect(page.locator('.room-tile')).toHaveText([`Ticks ${moved.ticks}, goal ${goal.ticks}`, `Ghosts ${moved.wasted}, goal ${goal.ghosts}`, 'Answer $t3: should be 24, now 0']);
    const band = page.locator('#room-status');
    await expect(band).toHaveAttribute('data-state', 'possessed');
    await expect(band.locator('.room-word')).toHaveText('Possessed');
    const look = await band.evaluate((el) => {
      const s = getComputedStyle(el);
      const ghost = el.querySelector('svg')!.getBoundingClientRect();
      return { bg: s.backgroundColor, color: s.color, width: Math.round(el.getBoundingClientRect().width), parent: Math.round(el.parentElement!.getBoundingClientRect().width), ghost: Math.round(ghost.height) };
    });
    expect(look.bg).toBe('rgb(24, 33, 42)'); // dark band
    expect(look.color).toBe('rgb(255, 253, 248)'); // light text
    expect(look.width).toBe(look.parent); // full width
    expect(look.ghost).toBe(64);
  });
  test('Undo, Start over and a language switch in the middle of a room keep the order', async ({ page }) => {
    await toRoom(page, 3);
    const first = await codes(page);
    await moveLine(page, 5, 'up');
    await page.locator('#room-up').click();
    const moved = await codes(page);
    expect(moved).not.toEqual(first);
    await page.locator('#lang-select').selectOption('zh-TW');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
    expect(await codes(page)).toEqual(moved);
    await expect(radio(page, 3)).toBeChecked(); // the moved line is still selected
    await expect(page.locator('#room-status .room-word')).toHaveText('被附身');
    await expect(page.locator('#room-undo')).toBeEnabled();
    await page.locator('#room-undo').click();
    expect((await codes(page))[3]).toBe('add $t3, $t2, $t2');
    await page.locator('#lang-select').selectOption('en');
    await page.locator('#room-reset').click();
    expect(await codes(page)).toEqual(first);
    await expect(page.locator('#room-status .room-careful')).toBeVisible();
    await expect(page.locator('input[name=room-line]:checked')).toHaveCount(0);
  });
});
test.describe('the tour stop for the rooms', () => {
  test('stop 5 shows room 2, Back and Esc put the start view back', async ({ page }) => {
    await page.goto('./');
    await page.locator('#tour-button').click();
    await expect(page.locator('.tour-count')).toHaveText('Step 1 of 6');
    for (let i = 0; i < 4; i++) await page.locator('#tour-next').click();
    await expect(page.locator('#tour-title')).toHaveText('Try the other rooms');
    await expect(page.locator('#room-h')).toHaveText('Room 2 of 3: Two ghosts');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#tour-title')).toHaveText('Move a line');
    await expect(page.locator('#start-fix')).toBeVisible();
    await expect(page.locator('#room-h')).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#room-h')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('#tour-button')).toBeFocused();
    await expect(page.locator('#room-h')).toHaveCount(0);
    await expect(page.locator('#start-run')).toBeVisible();
    await expect(page.locator('#start-result')).toHaveCount(0);
  });
  test('the tour closed inside room 3 puts back the room the student was in', async ({ page }) => {
    await toRoom(page, 3);
    await moveLine(page, 5, 'up');
    const moved = await codes(page);
    await page.locator('#tour-button').click();
    for (let i = 0; i < 4; i++) await page.locator('#tour-next').click();
    await expect(page.locator('#room-h')).toHaveText('Room 2 of 3: Two ghosts');
    await page.keyboard.press('Escape');
    await expect(page.locator('#room-h')).toHaveText('Room 3 of 3: The trap');
    expect(await codes(page)).toEqual(moved);
    await expect(radio(page, 4)).toBeChecked();
  });
});
for (const lang of LANGS) {
  test.describe(`rooms in ${lang.code}`, () => {
    for (const room of [2, 3] as const) {
      test(`room ${room}: nothing above the list changes height, at 1280 x 720 and 375 px; the room fits 1280 x 720; no sideways scroll at 375`, async ({ page }) => {
        await toRoom(page, room, lang.code);
        await expect(page.locator('html')).toHaveAttribute('lang', lang.htmlLang);
        const scene = SCENES[room];
        const table: Record<string, number[]> = {};
        for (const [w, h] of [[1280, 720], [375, 812]] as const) {
          await page.setViewportSize({ width: w, height: h });
          await page.locator('#room-reset').click();
          const heights: number[] = [await above(page)];
          if (w === 1280) {
            await page.evaluate(() => scrollTo(0, 0));
            const fit = await page.locator('.room').evaluate((el) => ({ top: el.getBoundingClientRect().top, bottom: el.getBoundingClientRect().bottom, h: innerHeight }));
            expect(fit.top, 'room top').toBeGreaterThanOrEqual(0);
            expect(fit.bottom, 'room bottom inside 720').toBeLessThanOrEqual(fit.h);
          }
          expect(await noSideways(page), `${w}: haunted`).toBe(true);
          await moveLine(page, scene.possessed[0], scene.possessed[1], scene.possessed[2]);
          await expect(page.locator('#room-status')).toHaveAttribute('data-state', 'possessed');
          heights.push(await above(page));
          expect(await noSideways(page), `${w}: possessed`).toBe(true);
          await page.locator('#room-reset').click();
          await moveLine(page, scene.clear[0], scene.clear[1], scene.clear[2]);
          await expect(page.locator('#room-status')).toHaveAttribute('data-state', 'clear');
          heights.push(await above(page));
          expect(await noSideways(page), `${w}: clear`).toBe(true);
          table[`${w}`] = heights;
          expect(new Set(heights).size, `${lang.code} room ${room} at ${w}: haunted, possessed, clear = ${heights.join(', ')}`).toBe(1);
        }
        console.log(`above-list ${lang.code} room ${room}: ${JSON.stringify(table)}`);
      });
    }
    test('room 3 fits 1280 x 720 when recording', async ({ page }) => {
      for (const room of [2, 3]) {
        await page.goto(`./?record=1&room=${room}&lang=${lang.code}`);
        await expect(page.locator('#room-h')).toBeVisible();
        const fit = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight, h: innerHeight, bottom: document.querySelector('.room')!.getBoundingClientRect().bottom }));
        expect(fit.scroll, `room ${room} page height`).toBeLessThanOrEqual(fit.h);
        expect(fit.bottom).toBeLessThanOrEqual(fit.h);
      }
    });
    test('axe: 0 serious or critical when haunted, possessed and clear, in both rooms', async ({ page }) => {
      for (const room of [2, 3] as const) {
        await toRoom(page, room, lang.code);
        expect(await serious(page), `room ${room} haunted`).toEqual([]);
        const scene = SCENES[room];
        await moveLine(page, scene.possessed[0], scene.possessed[1], scene.possessed[2]);
        await expect(page.locator('#room-status')).toHaveAttribute('data-state', 'possessed');
        expect(await serious(page), `room ${room} possessed`).toEqual([]);
        await page.locator('#room-reset').click();
        await moveLine(page, scene.clear[0], scene.clear[1], scene.clear[2]);
        await expect(page.locator('#room-status')).toHaveAttribute('data-state', 'clear');
        expect(await serious(page), `room ${room} clear`).toEqual([]);
      }
    });
  });
}
