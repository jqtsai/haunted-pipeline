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

test('1280 x 720 keeps three large teaching ghosts visible in normal and recording modes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const url of ['./', './?record=1&full=1']) {
    await page.goto(url);
    await run(page).click();
    await expect(page.locator('table.timeline')).toBeVisible();
    const ghosts = await page.locator('.timeline .ghost-button').evaluateAll((els) => els.slice(0, 3).map((el) => {
      const button = el.getBoundingClientRect();
      const sprite = el.querySelector('svg')!.getBoundingClientRect();
      return { text: el.textContent?.trim(), top: button.top, bottom: button.bottom, spriteWidth: sprite.width, spriteHeight: sprite.height };
    }));
    expect(ghosts.map((g) => g.text), url).toEqual(['stall', 'flush', 'stall']);
    for (const ghost of ghosts) {
      expect(ghost.top, `${url} ${ghost.text} top`).toBeGreaterThanOrEqual(0);
      expect(ghost.bottom, `${url} ${ghost.text} bottom`).toBeLessThanOrEqual(720);
      // At 50% video scale this remains roughly 15 by 16 CSS px.
      expect(ghost.spriteWidth, `${url} ${ghost.text} width`).toBeGreaterThanOrEqual(29);
      expect(ghost.spriteHeight, `${url} ${ghost.text} height`).toBeGreaterThanOrEqual(32);
    }
    const stageSize = await page.locator('.timeline td.stage-if').first().evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
    expect(stageSize, `${url} stage label size`).toBeGreaterThanOrEqual(13.6);
  }
});

test('pagination controls appear only when the trace needs another page', async ({ page }) => {
  await page.goto('./');
  await run(page).click();
  await expect(page.getByRole('button', { name: /Previous rows/ })).toBeHidden();
  await expect(page.getByRole('button', { name: /Next rows/ })).toBeHidden();
  await expect(page.locator('.timeline-page-indicator')).toBeHidden();
  await expect(page.locator('#export-svg')).toBeVisible();

  await page.locator('#editor-input').fill(`.text
main:
  li $t0, 0
  li $t1, 120
loop:
  addiu $t0, $t0, 1
  bne $t0, $t1, loop
  li $v0, 10
  syscall
`);
  await run(page).click();
  await expect(page.getByRole('button', { name: /Previous rows/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Next rows/ })).toBeVisible();
  await expect(page.locator('.timeline-page-indicator')).toContainText(/page 2 of 2/);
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
  await page.goto('./?record=1&full=1');
  await run(page).click();
  await expect(page.locator('#result-card')).toContainText('19 ghosts: 10 branch stalls, 9 flushes.');
  const editorFrame = await page.locator('#editor-input').evaluate((editor) => {
    const textarea = editor as HTMLTextAreaElement;
    const style = getComputedStyle(textarea);
    const lineHeight = Number.parseFloat(style.lineHeight);
    const lines = textarea.value.split('\n');
    const first = Math.floor(textarea.scrollTop / lineHeight);
    const count = Math.ceil(textarea.clientHeight / lineHeight);
    const visible = lines.slice(first, first + count);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;
    context.font = style.font;
    const widest = Math.max(...visible.map((line) => context.measureText(line).width));
    const available = textarea.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    return { firstLine: first + 1, firstText: visible[0]?.trim(), widest, available, scrollLeft: textarea.scrollLeft };
  });
  expect(editorFrame.firstLine).toBe(11);
  expect(editorFrame.firstText).toMatch(/^main:\s+li/);
  expect(editorFrame.scrollLeft).toBe(0);
  expect(editorFrame.widest).toBeLessThanOrEqual(editorFrame.available);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expect(page.locator('table.timeline')).toBeVisible();
  await expect(page.locator('.timeline .ghost-sprite').first()).toBeInViewport();
  await expect(page.locator('#tour-button')).toBeVisible();
  expect(await serious(page)).toEqual([]);
});
// v7 design round.
test('after Run at 1280 x 720 no control is covered by the sticky result card', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./');
  await run(page).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  const covered = await page.evaluate(() => {
    const dock = document.querySelector('.result-dock')!;
    const controls = [...document.querySelectorAll('button, input, select, textarea, summary, a[href], [role="switch"]')];
    return controls.filter((el) => {
      if (dock.contains(el) && el.closest('#result-card') !== null) return false;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.bottom < 0 || r.top > innerHeight) return false;
      // Probe the corners and the centre that lie inside the viewport.
      const pts = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]] as const;
      return pts.some(([fx, fy]) => {
        const x = r.left + r.width * fx, y = r.top + r.height * fy;
        if (y < 0 || y > innerHeight) return false;
        const top = document.elementFromPoint(x, y);
        return top !== null && top !== el && !el.contains(top) && dock.contains(top) && !dock.contains(el) || (top !== null && top.closest('#result-card') !== null && el.closest('#result-card') === null);
      });
    }).map((el) => (el.textContent ?? '').trim().slice(0, 30) || el.id);
  });
  expect(covered).toEqual([]);
  await expect(page.locator('.result-dock [role="switch"], .result-dock button[aria-pressed], .result-dock input').first()).toBeVisible();
});
test('every ghost label fits its timeline cell in all seven languages', async ({ page }) => {
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : 812 });
    for (const lang of ['en', 'es', 'ja', 'ko', 'vi', 'zh-CN', 'zh-TW']) {
      await page.goto('./');
      await page.locator('#lang-select').selectOption(lang);
      await run(page).click();
      await expect(page.locator('.timeline .ghost-button').first()).toBeVisible();
      const bad = await page.locator('.timeline .ghost-button').evaluateAll((btns) => btns.flatMap((btn) => {
        const cell = btn.closest('td')!.getBoundingClientRect();
        // Everything that is painted: the drawing and any text that is not visually hidden.
        const parts = [...btn.children].filter((c) => !c.classList.contains('visually-hidden'));
        return parts.filter((c) => {
          const r = c.getBoundingClientRect();
          return r.left < cell.left - 0.5 || r.right > cell.right + 0.5 || r.top < cell.top - 0.5 || r.bottom > cell.bottom + 0.5;
        }).map(() => btn.getAttribute('aria-label') ?? '');
      }));
      expect(bad, `${lang} at ${width}`).toEqual([]);
      // The word stays available as text and as the start of the accessible name.
      const first = page.locator('.timeline .ghost-button').first();
      const word = (await first.textContent())?.trim() ?? '';
      expect(word.length).toBeGreaterThan(0);
      expect(await first.getAttribute('aria-label')).toMatch(new RegExp(`^${word}`));
    }
  }
});
test('recording mode lands the scroll after Run on the result card, with no button row half cut', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./?record=1&full=1');
  await run(page).click();
  await expect(page.locator('table.timeline')).toBeVisible();
  const cut = await page.evaluate(() => {
    const card = document.querySelector('#result-card')!.getBoundingClientRect();
    const row = document.querySelector('#controls-mount .button-row')!.getBoundingClientRect();
    return { cardTop: card.top, rowBottom: row.bottom, partial: row.top < 0 && row.bottom > 0 };
  });
  expect(cut.partial).toBe(false);
  expect(cut.cardTop).toBeGreaterThanOrEqual(0);
  expect(cut.cardTop).toBeLessThanOrEqual(8);
});
