// @vitest-environment jsdom
// v8 requirements 2 and 3: what the start view shows before and after Run.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { analyze } from '../../../src/ui/start/analysis';
import { mountStartView } from '../../../src/ui/start/view';
const START = readFileSync(resolve(__dirname, '../../../src/examples/start-loop.s'), 'utf8');
const r = analyze(START);
if (!r.ok) throw new Error(r.message);
const a = r.value;
let mount: HTMLElement;
let opened: string | null;
let said: string[];
beforeEach(() => {
  document.body.innerHTML = '<main><div id="m"></div></main>';
  mount = document.getElementById('m')!;
  opened = null;
  said = [];
  mountStartView(mount, { source: START, openFull: (s) => { opened = s; }, announce: (m) => said.push(m) });
});
const q = (sel: string) => mount.querySelector<HTMLElement>(sel);
const text = () => mount.textContent ?? '';
const press = (id: string) => q(`#${id}`)!.click();
describe('before Run', () => {
  it('shows the sentence, the 5 steps, 8 code lines and one Run button, nothing else to press', () => {
    expect(q('#start-title')!.textContent).toBe('See why your MIPS code makes the CPU wait.');
    expect([...mount.querySelectorAll('.start-steps strong')].map((e) => e.textContent)).toEqual(['IF', 'ID', 'EX', 'MEM', 'WB']);
    expect(mount.querySelectorAll('.start-code li')).toHaveLength(8);
    expect([...mount.querySelectorAll('button')].map((b) => b.id)).toEqual(['start-run']);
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
  it('says the real cycles, ghosts and passes, and announces it', () => {
    const sentence = q('.start-sentence')!.textContent!;
    expect(sentence).toContain(`${a.on.cycles} cycles`);
    expect(sentence).toContain(`${a.on.ghosts} ghosts`);
    expect(sentence).toContain(`${a.loops} times`);
    expect(said).toEqual([sentence]);
    expect(document.activeElement).toBe(q('#start-result'));
  });
  it('names the 2 biggest groups and tags their lines with text, not colour alone', () => {
    expect(mount.querySelectorAll('.start-groups li')).toHaveLength(a.on.groups.length);
    const tagged = [...mount.querySelectorAll('.start-code li.is-ghost')];
    expect(tagged.length).toBeGreaterThan(0);
    for (const li of tagged) expect(li.querySelector('.start-tag')!.textContent).toMatch(/^ghost \d$/);
    expect(q('.start-groups')!.textContent).toContain('ble is really two: slt works out $at, then beq');
  });
  it('the timeline is a captioned table of the first pass with stall and flush as text', () => {
    const table = q('table')!;
    expect(table.querySelector('caption')!.textContent).not.toBe('');
    expect(table.querySelectorAll('tbody tr')).toHaveLength(a.pass.to - a.pass.from + 1);
    for (const th of table.querySelectorAll('thead th, tbody th')) expect(th.getAttribute('scope')).toMatch(/^(col|row)$/);
    expect(table.querySelector('td.stage-stall')!.textContent).toBe('stall');
    expect(table.querySelector('td.stage-flush')!.textContent).toBe('flush');
    for (const svg of table.querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(q('.start-scroll')!.getAttribute('aria-labelledby')).toBe('start-tl-h');
  });
  it('Try this shows the forwarding-off numbers and one line on forwarding, and turns back', () => {
    press('start-try');
    expect(text()).toContain(`ghosts go from ${a.on.ghosts} to ${a.off.ghosts} and cycles from ${a.on.cycles} to ${a.off.cycles}`);
    expect(text()).toContain('Forwarding is a shortcut');
    expect(q('.start-sentence')!.textContent).toContain(`${a.off.cycles} cycles`);
    expect(document.activeElement).toBe(q('#start-try'));
    press('start-try');
    expect(text()).not.toContain('Forwarding is a shortcut');
    expect(q('#start-try')!.textContent).toBe('Try this: turn forwarding off');
  });
  it('Open the full simulator hands over the program', () => {
    press('start-open');
    expect(opened).toBe(START);
  });
});
