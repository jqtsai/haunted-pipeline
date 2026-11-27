// v7 design R4: browser microcopy keeps one key and placeholder contract in seven languages.
import { afterEach, describe, expect, it } from 'vitest';
import { CATALOGS, LANGS, placeholders, setLang } from '../../src/ui/i18n';
import { UI_COPY, UI_ONLY_KEYS, uiT, type UiCopyKey } from '../../src/ui/i18n/uiCopy';

afterEach(() => setLang('en'));
const copy = (lang: string) => UI_COPY[lang]!;
const uiOnly = new Set<UiCopyKey>(UI_ONLY_KEYS);

describe('v7 browser microcopy', () => {
  const english = copy('en');
  const englishKeys = Object.keys(english).sort() as UiCopyKey[];

  it('has the same keys in all seven languages and only adds declared UI-only keys', () => {
    expect(Object.keys(UI_COPY).sort()).toEqual([...LANGS].sort());
    for (const lang of LANGS) {
      expect(Object.keys(copy(lang)).sort(), lang).toEqual(englishKeys);
      for (const key of englishKeys) {
        if (!uiOnly.has(key)) expect(CATALOGS[lang]?.[key], `${lang} ${key} exists in the base catalogue`).toBeTypeOf('string');
      }
    }
  });

  it('keeps placeholders and resolves every template', () => {
    for (const lang of LANGS) {
      setLang(lang);
      for (const key of englishKeys) {
        expect(placeholders(copy(lang)[key]!), `${lang} ${key}`).toEqual(placeholders(english[key]!));
        expect(uiT(key, { line: 7, n: 2, ghosts: '3 ghosts', parts: '2 branch stalls, 1 flush' })).not.toMatch(/\{\w+\}/);
      }
    }
  });

  it('keeps non-English wording distinct and the action-oriented English copy concise', () => {
    for (const lang of LANGS.filter((x) => x !== 'en')) {
      for (const key of englishKeys) expect(copy(lang)[key], `${lang} ${key}`).not.toBe(english[key]);
    }
    for (const key of ['editor.help', 'fwd.help', 'branch.help', 'tl.note1', 'tt.help', 'delay.help', 'cache.note', 'ch.intro', 'cc.intro', 'pred.help'] as const) {
      expect(english[key]!.split(/\s+/).length, key).toBeLessThanOrEqual(14);
    }
  });
});
