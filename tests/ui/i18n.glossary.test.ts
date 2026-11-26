// v5 R2.3: every language has a glossary file in docs/i18n/, and its messages use the glossary terms.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../../src/ui/i18n';
const REQUIRED = ['stall', 'forwarding', 'hazard', 'flush', 'branch delay slot', 'cache hit', 'cache miss'];
const root = resolve(__dirname, '../..');
function rows(code: string): { term: string; translation: string; keys: string[] }[] {
  const text = readFileSync(resolve(root, `docs/i18n/${code}.md`), 'utf8');
  const out: { term: string; translation: string; keys: string[] }[] = [];
  for (const line of text.split('\n')) {
    const m = /^\| (.+?) \| (.+?) \| (.+?) \|$/.exec(line);
    if (m === null || m[1] === 'English' || /^-+$/.test(m[1]!)) continue;
    out.push({ term: m[1]!, translation: m[2]!, keys: m[3]!.split(',').map((k) => k.trim()).filter((k) => k !== '—') });
  }
  return out;
}
describe.each(LANGUAGES.filter((l) => l.code !== 'en'))('glossary: $code', (lang) => {
  const file = `docs/i18n/${lang.code}.md`;
  it('exists, names the language and says whether it was reviewed', () => {
    expect(existsSync(resolve(root, file)), file).toBe(true);
    const text = readFileSync(resolve(root, file), 'utf8');
    expect(text).toContain(`\`${lang.code}\``);
    expect(text).toMatch(/Status: /);
    if (lang.code !== 'zh-TW') expect(text).toMatch(/AI translation\. No native speaker has reviewed it\./);
  });
  it('lists the required course terms', () => {
    const terms = rows(lang.code).map((r) => r.term);
    for (const t of REQUIRED) expect(terms, t).toContain(t);
  });
  it('every term appears in each message key listed for it', () => {
    const catalogue = lang.messages as Readonly<Record<string, string>>;
    for (const r of rows(lang.code)) {
      expect(r.keys.length, r.term).toBeGreaterThan(0);
      for (const k of r.keys) {
        expect(catalogue[k], `${lang.code} ${k}`).toBeDefined();
        expect(catalogue[k]!.toLowerCase(), `${lang.code} "${r.term}" -> ${k}`).toContain(r.translation.toLowerCase());
      }
    }
  });
});
