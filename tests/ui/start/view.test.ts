// @vitest-environment jsdom
// v9 plain start view (.kiro/specs/haunted-pipeline-v9-plain-start, requirements 1 to 4): what the page shows before
// Run, after Run and after the move. Every expected number comes from analyze() on the two orders, never a literal.
import { beforeEach, describe, expect, it } from 'vitest';
import { START_SOURCE } from '../../../src/examples';
import { setLang } from '../../../src/ui/i18n';
import { mountStartView, planFix } from '../../../src/ui/start/view';
const plan = planFix(START_SOURCE);
if (!plan.ok) throw new Error(plan.message);
const P = plan.value;
const fix = P.fix!;
const LINES = START_SOURCE.replace(/\n+$/, '').split('\n');
let mount: HTMLElement;
let opened: string | null;
let said: string[];
beforeEach(() => {
  setLang('en');
  document.body.innerHTML = '<main><div id="m"></div></main>';
  mount = document.getElementById('m')!;
  opened = null;
  said = [];
  mountStartView(mount, { source: START_SOURCE, openFull: (s) => { opened = s; }, announce: (m) => said.push(m) });
});
const q = (sel: string) => mount.querySelector<HTMLElement>(sel);
const text = () => mount.textContent ?? '';
const press = (id: string) => q(`#${id}`)!.click();
const primary = () => [...mount.querySelectorAll('button.primary')].map((b) => b.id);
describe('before Run', () => {
  it('shows the title, the 5 stations with plain words, the ghost line, every code line and one Run button', () => {
    expect(q('#start-title')!.textContent).toBe('See where your program makes the computer wait.');
    expect([...mount.querySelectorAll('.start-station strong')].map((e) => e.textContent)).toEqual(['fetch', 'decode', 'math', 'memory', 'save']);
    expect([...mount.querySelectorAll('.start-station .start-code-name')].map((e) => e.textContent)).toEqual(['IF', 'ID', 'EX', 'MEM', 'WB']);
    expect(q('.start-ghost-intro')!.textContent).toBe('Sometimes a line needs a value that is not ready. It waits, and a tick is wasted. We call that wasted tick a ghost.');
    expect(q('.start-ghost-intro svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(mount.querySelectorAll('.start-code li')).toHaveLength(LINES.length);
    expect([...mount.querySelectorAll('button')].map((b) => b.id)).toEqual(['start-run']);
    expect(primary()).toEqual(['start-run']);
    expect(q('table')).toBeNull();
    expect(text()).not.toMatch(/Assemble|Step|Reset|Registers/);
  });
  it('headings: one h2 per section, no skipped levels', () => {
    const levels = [...mount.querySelectorAll('h2, h3')].map((h) => h.tagName);
    expect(levels[0]).toBe('H2');
    for (const s of mount.querySelectorAll('section')) expect(s.querySelector(':scope > h2'), s.className).not.toBeNull();
  });
});
describe('after Run', () => {
  beforeEach(() => press('start-run'));
  it('says the real ticks of this program and announces it', () => {
    const sentence = q('.start-sentence')!.textContent!;
    expect(sentence).toContain(`${LINES.length} lines`);
    expect(sentence).toContain(`it takes ${P.base.ideal} ticks`);
    expect(sentence).toContain(`This program took ${P.base.on.cycles} ticks`);
    expect(sentence).toContain(P.base.on.ghosts === 1 ? '1 tick was wasted: that is the ghost.' : `${P.base.on.ghosts} ticks were wasted`);
    expect(sentence).not.toMatch(/Yours/);
    expect(said).toEqual([sentence]);
    expect(document.activeElement).toBe(q('#start-result'));
  });
  it('names the waiting line and its producer, and tags them in the code with text, not colour alone', () => {
    const g = P.base.on.groups[0]!;
    expect(q('.start-wait')!.textContent).toContain(`Line ${g.consumerLine} needs the value line ${g.producerLine}`);
    const tagged = mount.querySelector('.start-code li.is-ghost')!;
    expect([...mount.querySelectorAll('.start-code li')].indexOf(tagged) + 1).toBe(g.consumerLine);
    expect(tagged.querySelector('.start-tag')!.textContent).toBe('ghost 1');
    expect(mount.querySelectorAll('.start-code li')[g.producerLine - 1]!.textContent).toContain(`its value goes to line ${g.consumerLine}`);
  });
  it('the timeline is a captioned table of the whole run with plain words and the wait as text', () => {
    const table = q('table')!;
    expect(table.querySelector('caption')!.textContent).not.toBe('');
    expect(table.querySelectorAll('tbody tr')).toHaveLength(P.base.instructions);
    expect(table.querySelectorAll('thead th')).toHaveLength(P.base.on.cycles + 1);
    for (const th of table.querySelectorAll('thead th, tbody th')) expect(th.getAttribute('scope')).toMatch(/^(col|row)$/);
    expect(table.querySelector('td.stage-stall')!.textContent).toMatch(/^wait/);
    expect(table.querySelector('td.stage-stall')!.textContent).toContain('ghost 1');
    const words = new Set([...table.querySelectorAll('td[class*="stage-"]:not(.stage-stall)')].map((td) => td.textContent!.split(/[↓ ]/)[0]));
    expect([...words].sort()).toEqual(['decode', 'fetch', 'math', 'memory', 'save']);
    expect(table.textContent).not.toMatch(/\b(IF|ID|EX|MEM|WB)\b/);
    for (const svg of table.querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(q('.start-scroll')!.getAttribute('aria-labelledby')).toBe('start-tl-h');
  });
  it('the row header shows "L4 add" and keeps the whole line in its accessible text', () => {
    const g = P.base.on.groups[0]!;
    const th = q('table')!.querySelectorAll('tbody th')[g.consumerLine - 1]!;
    const line = LINES[g.consumerLine - 1]!.trim().replace(/\s+/g, ' ');
    expect(th.querySelector('.mono')!.textContent).toBe(`L${g.consumerLine} ${line.split(' ')[0]}`);
    expect(th.textContent!.replace(/\s+/g, ' ')).toContain(line.replace(/^\w+ /, ''));
    expect(th.getAttribute('title')).toBe(`L${g.consumerLine} ${line}`);
  });
  it('the line held behind the waiting line says "in line", is not a ghost and has an accessible name', () => {
    const held = [...mount.querySelectorAll('td.is-held')];
    expect(held).toHaveLength(P.base.on.ghosts);
    for (const td of held) {
      expect(td.classList.contains('stage-stall')).toBe(false);
      expect(td.querySelector('[aria-hidden="true"]')!.textContent).toBe('in line');
      expect(td.textContent).toContain(`held in line behind line ${P.base.on.groups[0]!.consumerLine}, which is waiting`);
    }
    expect(mount.querySelectorAll('td.stage-stall, td.stage-flush')).toHaveLength(P.base.on.ghosts);
  });
  it('the move is the one filled button; Run and Open are secondary', () => {
    expect(primary()).toEqual(['start-fix']);
    expect(q('#start-fix')!.textContent).toBe(`Move line ${fix.line} up`);
  });
  it('the note names no other product and compares with nobody', () => {
    expect(q('.start-note')!.textContent).toBe('Paste your own program. It names the line that waits and what it waits for. When it finds a line worth moving, it says so.');
  });
  it('Open the full simulator hands over the program', () => {
    press('start-open');
    expect(opened).toBe(START_SOURCE);
  });
});
describe('after the move', () => {
  beforeEach(() => { press('start-run'); press('start-fix'); });
  it('says what changed, then why, with numbers from the two analyses', () => {
    expect(q('.start-sentence')!.textContent).toBe(`${P.base.on.cycles} ticks became ${fix.after.on.cycles}. The ghost is gone.`);
    expect(q('.start-wait')!.textContent).toBe('The line you moved did not need the value, so it used the tick that was wasted.');
    expect(said.at(-1)).toBe(`${P.base.on.cycles} ticks became ${fix.after.on.cycles}. The ghost is gone. The line you moved did not need the value, so it used the tick that was wasted.`);
  });
  it('marks the moved line "moved" in the code and in the timeline, at its new place', () => {
    const at = fix.line - 1;
    const li = mount.querySelectorAll('.start-code li')[at - 1]!;
    expect(li.querySelector('code')!.textContent).toBe(LINES[fix.line - 1]);
    expect(li.querySelector('.start-moved')!.textContent).toBe('moved');
    const th = q('table')!.querySelectorAll('tbody th')[at - 1]!;
    expect(th.querySelector('.start-moved')!.textContent).toBe('moved');
    expect(mount.querySelectorAll('.start-moved')).toHaveLength(2);
  });
  it('the timeline has the new tick count, and no wait or held cell is left', () => {
    expect(q('table')!.querySelectorAll('thead th')).toHaveLength(fix.after.on.cycles + 1);
    expect(mount.querySelectorAll('td.stage-stall, td.is-held')).toHaveLength(fix.after.on.ghosts);
  });
  it('Put it back is secondary, Run stays secondary, and putting back restores the first result exactly', () => {
    expect(q('#start-fix')!.textContent).toBe('Put it back');
    expect(primary()).toEqual([]);
    press('start-fix');
    const back = mount.innerHTML;
    // A fresh page run once draws the same thing.
    const other = document.createElement('div');
    mountStartView(other, { source: START_SOURCE, openFull: () => {}, announce: () => {} });
    other.querySelector<HTMLElement>('#start-run')!.click();
    expect(back).toBe(other.innerHTML);
  });
});
