// v6 R1.4 to R1.6. V6-4: the ghost counts of the result card; V6-5: its sentence, in every language.
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import type { HazardKind } from '../../src/core/pipeline';
import { LANGUAGES, setLang, placeholders, CATALOGS } from '../../src/ui/i18n';
import { cardText, ghostSummaryText, summarizeGhosts } from '../../src/ui/resultCard';
const KINDS: HazardKind[] = ['raw', 'load-use', 'branch-data', 'control', 'mispredict'];
const kinds = fc.array(fc.constantFrom(...KINDS), { maxLength: 80 });
afterEach(() => setLang('en'));
describe('V6-4 summarizeGhosts', () => {
  it('the total is the number of hazards and the kind counts add up to it', () => {
    fc.assert(fc.property(kinds, (ks) => {
      const c = summarizeGhosts(ks.map((kind) => ({ kind })));
      expect(c.total).toBe(ks.length);
      expect(c.data + c.branch).toBe(c.total);
      expect(c.data).toBe(ks.filter((k) => k === 'raw' || k === 'load-use').length);
    }));
  });
  it('the order of the hazards does not change the counts', () => {
    fc.assert(fc.property(kinds, fc.nat(), (ks, seed) => {
      const rotated = ks.length === 0 ? ks : [...ks.slice(seed % ks.length), ...ks.slice(0, seed % ks.length)];
      expect(summarizeGhosts(rotated.map((kind) => ({ kind })))).toEqual(summarizeGhosts(ks.map((kind) => ({ kind }))));
    }));
  });
});
describe('V6-5 result card text', () => {
  it('English: names the total and every non-zero kind, and leaves out the zero ones', () => {
    fc.assert(fc.property(fc.nat(5000), fc.nat(5000), (data, branch) => {
      const text = ghostSummaryText({ total: data + branch, data, branch });
      if (data + branch === 0) return;
      expect(text).toContain((data + branch).toLocaleString('en-US'));
      expect(text.includes(`${data.toLocaleString('en-US')} data`)).toBe(data > 0);
      expect(text.includes(`${branch.toLocaleString('en-US')} branch`)).toBe(branch > 0);
    }));
  });
  it('the example from the brief keeps the counts and adds the v7 next step', () => {
    expect(ghostSummaryText({ total: 19, data: 9, branch: 10 })).toBe('19 ghosts clocked in: 10 branch, 9 data. Inspect below.');
    expect(ghostSummaryText({ total: 1, data: 1, branch: 0 })).toBe('1 ghost clocked in: 1 data. Inspect below.');
  });
  it('every state has a text, and every language keeps the placeholders of the card messages', () => {
    const en = CATALOGS['en']!;
    for (const l of LANGUAGES) {
      setLang(l.code);
      for (const text of [cardText({ kind: 'before' }), cardText({ kind: 'running' }), cardText({ kind: 'paused' }), cardText({ kind: 'waiting' }), cardText({ kind: 'asm-error', line: 7 }),
        cardText({ kind: 'run-error' }), cardText({ kind: 'done', counts: { total: 3, data: 1, branch: 2 }, forwarding: true }),
        cardText({ kind: 'done', counts: { total: 0, data: 0, branch: 0 }, forwarding: true }), cardText({ kind: 'done', counts: { total: 0, data: 0, branch: 0 }, forwarding: false })]) {
        expect(text.trim(), l.code).not.toBe('');
        expect(text, l.code).not.toMatch(/\{\w+\}/);
      }
      expect(cardText({ kind: 'asm-error', line: 7 }), l.code).toContain('7');
      for (const k of Object.keys(en).filter((x) => x.startsWith('card.'))) expect(placeholders(l.messages[k as never]), `${l.code} ${k}`).toEqual(placeholders(en[k]!));
    }
  });
});
