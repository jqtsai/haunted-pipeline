// v6 R1.4 to R1.6. V6-4: card counts match the grouped ghost-list kinds; V6-5: text in every language.
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import type { HazardKind } from '../../src/core/pipeline';
import { LANGUAGES, setLang, placeholders, CATALOGS } from '../../src/ui/i18n';
import { cardText, ghostSummaryText, summarizeGhosts, type GhostCounts } from '../../src/ui/resultCard';

const KINDS: HazardKind[] = ['raw', 'load-use', 'branch-data', 'control', 'mispredict'];
const kinds = fc.array(fc.constantFrom(...KINDS), { maxLength: 80 });
const ZERO: GhostCounts = { total: 0, raw: 0, loadUse: 0, branchStall: 0, flush: 0, mispredict: 0 };
afterEach(() => setLang('en'));

describe('V6-4 summarizeGhosts', () => {
  it('uses the ghost-list kind partition and every kind count adds up to the total', () => {
    fc.assert(fc.property(kinds, (ks) => {
      const c = summarizeGhosts(ks.map((kind) => ({ kind })));
      expect(c.total).toBe(ks.length);
      expect(c.raw + c.loadUse + c.branchStall + c.flush + c.mispredict).toBe(c.total);
      expect(c.raw).toBe(ks.filter((k) => k === 'raw').length);
      expect(c.loadUse).toBe(ks.filter((k) => k === 'load-use').length);
      expect(c.branchStall).toBe(ks.filter((k) => k === 'branch-data').length);
      expect(c.flush).toBe(ks.filter((k) => k === 'control').length);
      expect(c.mispredict).toBe(ks.filter((k) => k === 'mispredict').length);
    }));
  });

  it('the order of hazards does not change any count', () => {
    fc.assert(fc.property(kinds, fc.nat(), (ks, seed) => {
      const rotated = ks.length === 0 ? ks : [...ks.slice(seed % ks.length), ...ks.slice(0, seed % ks.length)];
      expect(summarizeGhosts(rotated.map((kind) => ({ kind })))).toEqual(summarizeGhosts(ks.map((kind) => ({ kind }))));
    }));
  });
});

describe('V6-5 result card text', () => {
  it('English names the total and every non-zero ghost-list kind', () => {
    fc.assert(fc.property(fc.record({ raw: fc.nat(5000), loadUse: fc.nat(5000), branchStall: fc.nat(5000), flush: fc.nat(5000), mispredict: fc.nat(5000) }), (parts) => {
      const total = Object.values(parts).reduce((a, b) => a + b, 0);
      if (total === 0) return;
      const text = ghostSummaryText({ total, ...parts });
      expect(text).toContain(total.toLocaleString('en-US'));
      for (const [field, label] of [['raw', 'RAW stalls'], ['loadUse', 'load-use stalls'], ['branchStall', 'branch stalls'], ['flush', 'flushes'], ['mispredict', 'mispredicts']] as const) {
        expect(text.includes(`${parts[field].toLocaleString('en-US')} ${label}`)).toBe(parts[field] > 0);
      }
    }));
  });

  it('loop-sum agrees with its two grouped ghost-list entries', () => {
    const counts = summarizeGhosts([
      ...Array.from({ length: 10 }, () => ({ kind: 'branch-data' as const })),
      ...Array.from({ length: 9 }, () => ({ kind: 'control' as const })),
    ]);
    expect(ghostSummaryText(counts)).toBe('19 ghosts: 10 branch stalls, 9 flushes.');
  });

  it('every state has text in all seven languages with no unresolved placeholder', () => {
    const en = CATALOGS['en']!;
    const mixed: GhostCounts = { total: 5, raw: 1, loadUse: 1, branchStall: 1, flush: 1, mispredict: 1 };
    for (const l of LANGUAGES) {
      setLang(l.code);
      for (const text of [cardText({ kind: 'before' }), cardText({ kind: 'running' }), cardText({ kind: 'paused' }), cardText({ kind: 'waiting' }), cardText({ kind: 'asm-error', line: 7 }),
        cardText({ kind: 'run-error' }), cardText({ kind: 'done', counts: mixed, forwarding: true }),
        cardText({ kind: 'done', counts: ZERO, forwarding: true }), cardText({ kind: 'done', counts: ZERO, forwarding: false })]) {
        expect(text.trim(), l.code).not.toBe('');
        expect(text, l.code).not.toMatch(/\{\w+\}/);
      }
      expect(cardText({ kind: 'asm-error', line: 7 }), l.code).toContain('7');
      for (const k of Object.keys(en).filter((x) => x.startsWith('card.'))) expect(placeholders(l.messages[k as never]), `${l.code} ${k}`).toEqual(placeholders(en[k]!));
    }
  });
});
