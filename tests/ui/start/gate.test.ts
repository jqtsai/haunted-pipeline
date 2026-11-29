// v8 requirement 1: when the start view is shown.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { showStartView, startHref, wantsStart, withoutStartFlag } from '../../../src/ui/start/gate';
const base = { search: '', hash: '', stored: null, recording: false, hasShare: false };
describe('showStartView', () => {
  it('shows on a first visit', () => expect(showStartView(base)).toBe(true));
  it('skips with ?full=1, a share link or a stored choice', () => {
    expect(showStartView({ ...base, search: '?full=1' })).toBe(false);
    expect(showStartView({ ...base, search: '?lang=ja&full=1' })).toBe(false);
    expect(showStartView({ ...base, hasShare: true })).toBe(false);
    expect(showStartView({ ...base, stored: 'full' })).toBe(false);
  });
  it('?start=1 wins over a stored choice', () => {
    expect(showStartView({ ...base, search: '?start=1', stored: 'full' })).toBe(true);
  });
  it('any other stored value still shows it', () => {
    fc.assert(fc.property(fc.string().filter((s) => s !== 'full'), (stored) => showStartView({ ...base, stored })));
  });
  it('never throws on any address', () => {
    fc.assert(fc.property(fc.string(), fc.string(), (search, hash) => typeof showStartView({ ...base, search, hash }) === 'boolean'));
  });
});
describe('recording', () => {
  it('?record=1 shows the start view whatever is stored or in the hash', () => {
    expect(showStartView({ ...base, recording: true, stored: 'full', hasShare: true })).toBe(true);
  });
  it('?record=1&full=1 records the full simulator', () => {
    expect(showStartView({ ...base, recording: true, search: '?record=1&full=1' })).toBe(false);
  });
});
describe('links', () => {
  it('the back link drops full=1 and the share hash, keeps other parameters', () => {
    const href = startHref('https://x.test/haunted-pipeline/?lang=ja&full=1#s=abc');
    expect(href).toBe('https://x.test/haunted-pipeline/?lang=ja&start=1');
    expect(wantsStart(new URL(href).search)).toBe(true);
  });
  it('start=1 is removed once the start view is open', () => {
    expect(withoutStartFlag('https://x.test/p/?start=1&lang=es')).toBe('https://x.test/p/?lang=es');
  });
});
