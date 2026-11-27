// Measures the page after Run on the default example (v6 R2.5): total height and where the timeline and ghost summary start.
// Usage: node scripts/measure-page.mjs [url] [lang]   (default url http://localhost:4173/haunted-pipeline/)
import { chromium } from '@playwright/test';
const url = process.argv[2] ?? 'http://localhost:4173/haunted-pipeline/';
const lang = process.argv[3] ?? 'en';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
await page.goto(`${url}?lang=${lang}`);
const before = await page.evaluate(() => document.documentElement.scrollHeight);
await page.locator('#controls-mount button.primary').click();
await page.locator('table.timeline').waitFor();
await page.waitForTimeout(500);
const m = await page.evaluate(() => {
  const top = (sel) => { const e = document.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().top + window.scrollY) : null; };
  const r = document.querySelector('table.timeline')?.getBoundingClientRect();
  return {
    pageHeight: document.documentElement.scrollHeight,
    timelineTop: top('#timeline-section'),
    hazardsTop: top('.panel-hazards'),
    scrollY: Math.round(window.scrollY),
    timelineInViewportNow: r ? r.top < window.innerHeight && r.bottom > 0 : false,
    timelineTopInViewport: r ? Math.round(r.top) : null,
  };
});
console.log(JSON.stringify({ lang, viewport: '1280x720', heightBeforeRun: before, ...m }));
await browser.close();
