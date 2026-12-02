// @vitest-environment jsdom
// tasks.md 23.1: automated part of the keyboard and screen-reader pass (R13.4, R13.5, R13.7,
// R13.8, R13.10). A real browser and screen reader check is still needed for visual focus,
// 200% zoom and announcement wording; this test guards the structure.
import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mountApp, type App } from '../../src/ui/app';
import { createExamplesPicker } from '../../src/ui/examplesPicker';
import { EXAMPLES, findExample } from '../../src/examples';

const html = readFileSync(join(__dirname, '../../index.html'), 'utf8');
const tick = () => new Promise((r) => setTimeout(r, 0));

let app: App;
beforeEach(() => {
  document.body.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));
  app = mountApp(findExample('load-use')!.source, 'hint');
  createExamplesPicker(document.getElementById('examples-mount')!, EXAMPLES, (e) => app.loadSource(e.source));
});

const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!;
const live = () => `${document.getElementById('live-status')!.textContent}|${document.getElementById('live-alert')!.textContent}`;

/** A simplified accessible-name computation, enough for the elements this app uses. */
function accessibleName(el: Element): string {
  const label = el.getAttribute('aria-label');
  if (label) return label.trim();
  const by = el.getAttribute('aria-labelledby');
  if (by) return by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
  if (el.id) {
    const forLabel = document.querySelector(`label[for="${el.id}"]`);
    if (forLabel) return forLabel.textContent!.trim();
  }
  const text = el.textContent?.trim() ?? '';
  return text || (el.getAttribute('title') ?? '').trim();
}

function focusables(): Element[] {
  return [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
    .filter((el) => !(el as HTMLButtonElement).disabled && el.getAttribute('tabindex') !== '-1' || el.matches('[data-r]'));
}

describe('structure', () => {
  it('has the landmarks and one labelled region per panel', () => {
    expect(document.querySelectorAll('header').length).toBe(1);
    expect(document.querySelectorAll('main').length).toBe(1);
    expect(document.querySelectorAll('footer').length).toBe(1);
    const sections = [...document.querySelectorAll('main > section')];
    expect(sections.map((s) => document.getElementById(s.getAttribute('aria-labelledby')!)?.textContent)).toEqual([
      'Program', 'Controls', 'Time travel', 'Pipeline timeline', 'Ghosts (hazards)', 'Whole-run totals', 'Registers', 'Console', 'Floating-point registers', 'Memory', 'Branch predictor', 'Haunted Cache', 'Exorcism challenges',
    ]);
  });

  it('uses headings in order without skipping levels', () => {
    const levels = [...document.querySelectorAll('h1, h2, h3, h4')].map((h) => Number(h.tagName[1]));
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    levels.forEach((l, i) => i > 0 && expect(l).toBeLessThanOrEqual(levels[i - 1]! + 1));
  });

  it('has unique ids', () => {
    button('Run').click();
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('has two live regions for status and errors', () => {
    expect(document.getElementById('live-status')!.getAttribute('aria-live')).toBe('polite');
    expect(document.getElementById('live-alert')!.getAttribute('aria-live')).toBe('assertive');
  });
});

describe('keyboard', () => {
  it('every focusable control has a name, and no tabindex is positive', async () => {
    button('Run').click();
    await tick();
    for (const el of focusables()) {
      // An empty grid cell (no stage in that cycle) is announced as blank with its column
      // header, which is how data grids work; every other focus target needs a name.
      if (el.matches('td[data-r]') && el.textContent === '') continue;
      expect(accessibleName(el), el.outerHTML.slice(0, 120)).not.toBe('');
    }
    for (const el of document.querySelectorAll('[tabindex]')) {
      expect(Number(el.getAttribute('tabindex'))).toBeLessThanOrEqual(0);
    }
  });

  it('starts with skip links that point at real targets', () => {
    const links = [...document.querySelectorAll('a.skip-link')] as HTMLAnchorElement[];
    expect(focusables().slice(0, 2)).toEqual(links);
    for (const a of links) expect(document.getElementById(a.getAttribute('href')!.slice(1))).not.toBeNull();
  });

  it('the editor does not trap Tab', () => {
    const ta = document.getElementById('editor-input')!;
    const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    ta.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
  });

  it('the timeline grid has exactly one tab stop', () => {
    button('Run').click();
    expect(document.querySelectorAll('table.timeline [tabindex="0"]')).toHaveLength(1);
    expect(document.querySelectorAll('table.timeline .ghost-button[tabindex="0"]')).toHaveLength(0);
  });

  it('Enter on a ghost cell selects the hazard', () => {
    button('Run').click();
    const cell = document.querySelector('table.timeline .ghost-button')!.closest('td')!;
    cell.focus();
    cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(document.querySelector('.ghost-button')!.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelectorAll('.editor-gutter .is-highlight')).toHaveLength(2);
  });
});

describe('announcements (R13.10)', () => {
  it('announces assembled, exited, error and awaiting input', async () => {
    button('Assemble').click();
    await tick();
    expect(live()).toMatch(/^Assembled \d+ instructions/);

    button('Run').click();
    await tick();
    expect(live()).toMatch(/Program exited/);

    app.loadSource('add $t0, $t1');
    button('Run').click();
    await tick();
    expect(live()).toMatch(/1 assembly error/);

    app.loadSource('li $t0, 0x7fffffff\nadd $t0, $t0, $t0');
    button('Run').click();
    await tick();
    expect(live()).toMatch(/Line 2: Arithmetic overflow in add/);

    app.loadSource('li $v0, 5\nsyscall');
    button('Run').click();
    await tick();
    expect(live()).toMatch(/Waiting for input/);
    expect(document.activeElement?.id).toBe('syscall-input');
  });
});

describe('not color alone (R13.3, R13.7)', () => {
  it('stall and flush cells have text; ghosts name their hazard; sprites are hidden', () => {
    app.loadSource(findExample('loop-sum')!.source);
    button('Run').click();
    for (const td of document.querySelectorAll('td.stage-stall, td.stage-flush')) expect(td.textContent).toMatch(/stall|flush/);
    for (const b of document.querySelectorAll('.ghost-button')) expect(b.getAttribute('aria-label')).toMatch(/hazard: /);
    for (const svg of document.querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(document.getElementById('forwarding-switch')!.textContent).toMatch(/^(On|Off)$/);
  });
});
