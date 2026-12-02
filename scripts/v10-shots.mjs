// Screenshots of the v10 rooms after the review (docs/screenshots/v10b-*.png; the first set v10-*.png stays): English and Traditional Chinese, 1280x720, 375 px and
// ?record=1. Needs `npm run build` and `npx vite preview --port 4173` running. Usage: node scripts/v10-shots.mjs
import { chromium } from '@playwright/test';
const BASE = 'http://localhost:4173/haunted-pipeline/';
const OUT = 'docs/screenshots';
const LANGS = ['en', 'zh-TW'];
const MODES = [
  { id: '1280', record: false, viewport: { width: 1280, height: 720 }, full: false },
  { id: '375', record: false, viewport: { width: 375, height: 812 }, full: true },
  { id: 'record', record: true, viewport: { width: 1280, height: 720 }, full: false },
];

const SCENES = [
  { id: 'room1-after-move', room: 1 },
  { id: 'room2-start', room: 2 },
  { id: 'room2-possessed', room: 2, moves: [[6, 'up', 4]] },
  { id: 'room2-clear', room: 2, moves: [[4, 'down']] },
  { id: 'room3-start', room: 3 },
  { id: 'room3-possessed', room: 3, moves: [[5, 'up']] },
  { id: 'room3-clear', room: 3, moves: [[6, 'up', 2]] },
];
const browser = await chromium.launch();
const report = [];
for (const lang of LANGS) {
  for (const mode of MODES) {
    for (const scene of SCENES) {
      const ctx = await browser.newContext({ viewport: mode.viewport, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const qs = mode.record ? `?record=1${scene.room > 1 ? `&room=${scene.room}` : ''}&lang=${lang}` : `?start=1&lang=${lang}`;
      await page.goto(BASE + qs);
      await page.waitForSelector('#start-title');
      if (scene.room === 1) {
        await page.click('#start-run');
        await page.click('#start-fix');
      } else if (!mode.record) {
        // Through the page itself: room 1, its move, then the next-room buttons.
        await page.click('#start-run');
        await page.click('#start-fix');
        await page.click('#start-next');
        if (scene.room === 3) {
          await page.click('.room-line[data-line="4"] input');
          await page.click('#room-down');
          await page.click('#room-next');
        }
      }
      for (const [n, dir, times = 1] of scene.moves ?? []) {
        await page.click(`.room-line[data-line="${n}"] input`);
        for (let i = 0; i < times; i++) await page.click(dir === 'up' ? '#room-up' : '#room-down');
      }
      await page.waitForTimeout(100);
      const file = `${OUT}/v10b-${scene.id}-${lang}-${mode.id}.png`;
      await page.screenshot({ path: file, fullPage: mode.full });
      const m = await page.evaluate(() => ({
        sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        pageHeight: document.documentElement.scrollHeight,
        status: document.querySelector('#room-status')?.textContent ?? '',
      }));
      report.push({ file, ...m });
      await ctx.close();
    }
  }
}
await browser.close();
for (const r of report) console.log(`${r.file} sideways=${r.sideways} height=${r.pageHeight} | ${r.status}`);
