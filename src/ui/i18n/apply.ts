// DOM side of the language switch (v3 R8): fills the static HTML, sets <html lang> and builds the switch.
import { h } from '../dom';
import { HTML_LANG, LANGS, getLang, saveLang, setLang, t, type Lang, type StorageLike } from './index';
/** Native names: each language is written in itself, so it can be found whatever the page language is. */
const NATIVE_NAME: Readonly<Record<Lang, string>> = { en: 'English', 'zh-TW': '繁體中文' };
/** Texts of elements marked data-i18n, the document title and <html lang>. */
export function applyStatic(doc: Document = document): void {
  doc.documentElement.lang = HTML_LANG[getLang()];
  doc.title = t('doc.title');
  for (const el of doc.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = t(el.dataset['i18n']!);
}
/** A labelled native select. Changing it stores the choice and switches the language at once. */
export function createLanguageSwitch(mount: HTMLElement, storage: StorageLike | null): HTMLSelectElement {
  const select = h('select', { id: 'lang-select' },
    ...LANGS.map((l) => h('option', { value: l, lang: HTML_LANG[l] }, NATIVE_NAME[l])));
  select.value = getLang();
  select.addEventListener('change', () => {
    const lang = LANGS.find((l) => l === select.value) ?? 'en';
    saveLang(storage, lang);
    setLang(lang);
  });
  mount.append(h('span', { class: 'switch' }, h('label', { for: 'lang-select' }, t('lang.label')), select));
  return select;
}
