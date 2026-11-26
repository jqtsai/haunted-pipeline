// v5 R1.4 / V5-2: which language the page starts in.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { detectLang, matchBrowserTag } from '../../src/ui/i18n/detect';
import { LANGUAGES } from '../../src/ui/i18n/registry';
const codes = LANGUAGES.map((l) => l.code);
describe('detectLang', () => {
  it('V5-2: always returns a registered language, whatever the input', () => {
    fc.assert(fc.property(fc.string(), fc.option(fc.string()), fc.array(fc.string()), (search, stored, browser) =>
      codes.includes(detectLang({ search, stored, browser }))));
  });
  it('V5-2: ?lang= wins over storage, and storage wins over the browser', () => {
    fc.assert(fc.property(fc.constantFrom(...codes), fc.constantFrom(...codes), fc.constantFrom(...codes), (a, b, c) => {
      const browser = LANGUAGES.find((l) => l.code === c)!.tags.slice(0, 1);
      return detectLang({ search: `?x=1&lang=${a}`, stored: b, browser }) === a
        && detectLang({ search: '', stored: b, browser }) === b
        && detectLang({ search: '?lang=nope', stored: 'nope', browser }) === c;
    }));
  });
  it('is case-insensitive for ?lang= and ignores an unknown value', () => {
    expect(detectLang({ search: '?lang=ZH-tw' })).toBe('zh-TW');
    expect(detectLang({ search: '?lang=klingon', stored: 'zh-TW' })).toBe('zh-TW');
  });
  it('maps browser tags to languages', () => {
    const cases: Record<string, string> = {
      'en-US': 'en', 'en-GB': 'en', 'zh-TW': 'zh-TW', 'zh-HK': 'zh-TW', 'zh-Hant': 'zh-TW', 'zh-Hant-TW': 'zh-TW',
      'zh-CN': 'zh-CN', 'zh-SG': 'zh-CN', 'zh-Hans': 'zh-CN', 'zh-Hans-CN': 'zh-CN', zh: 'zh-CN',
      ja: 'ja', 'ja-JP': 'ja', ko: 'ko', 'ko-KR': 'ko', es: 'es', 'es-MX': 'es', 'es-419': 'es', vi: 'vi', 'vi-VN': 'vi', 'zh_TW': 'zh-TW',
    };
    for (const [tag, code] of Object.entries(cases)) expect(matchBrowserTag(tag), tag).toBe(codes.includes(code) ? code : null);
    expect(matchBrowserTag('fr-FR')).toBeNull();
    expect(matchBrowserTag('')).toBeNull();
  });
  it('takes the first browser language that is supported', () => {
    expect(detectLang({ browser: ['fr-FR', 'zh-TW', 'en'] })).toBe('zh-TW');
    expect(detectLang({ browser: ['fr', 'de'] })).toBe('en');
    expect(detectLang({})).toBe('en');
  });
});
