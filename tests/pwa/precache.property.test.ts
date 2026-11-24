import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildManifest, precacheList, validatePrecache, withBase } from '../../src/pwa/precache';
const arbBase = fc.stringMatching(/^\/[a-z0-9-]{1,12}\/$/);
const arbFile = fc.stringMatching(/^[a-z0-9]{1,8}(\/[a-z0-9]{1,8}){0,2}\.(js|css|png|svg|html|map)$/);
describe('precache helpers', () => {
  // P1: every precache entry starts with the base, and the list is valid for the files it came from.
  it('P1: every entry starts with the base and exists in the build', () => {
    fc.assert(fc.property(arbBase, fc.array(arbFile, { maxLength: 20 }), (base, files) => {
      const list = precacheList(files, base);
      const set = new Set(files);
      return list.every((u) => u.startsWith(base)) && validatePrecache(list, base, (r) => set.has(r)).length === 0;
    }));
  });
  it('never caches the worker itself or source maps, and always lists the base for navigations', () => {
    const list = precacheList(['sw.js', 'a.js', 'a.js.map'], '/x/');
    expect(list).toEqual(['/x/', '/x/a.js']);
  });
  it('withBase does not double slashes', () => {
    expect(withBase('/x/', '/a.js')).toBe('/x/a.js');
    expect(withBase('/x', './a.js')).toBe('/x/a.js');
  });
  it('validatePrecache reports entries outside the base and missing files', () => {
    expect(validatePrecache(['/y/a.js'], '/x/', () => true)).toHaveLength(1);
    expect(validatePrecache(['/x/a.js'], '/x/', () => false)).toHaveLength(1);
  });
  it('the manifest scope, start_url and icons are under the base', () => {
    fc.assert(fc.property(arbBase, (base) => {
      const m = buildManifest(base, { background: '#000000', theme: '#000000' });
      return m.start_url === base && m.scope === base && m.icons.every((i) => i.src.startsWith(base));
    }));
  });
});
