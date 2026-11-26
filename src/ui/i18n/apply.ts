// DOM side of the language switch (v3 R8, v5 R1.3): fills the static HTML, sets <html lang> and builds the switch.
import { h } from '../dom';
import { LANGUAGES, getLang, htmlLangOf, isLang, saveLang, setLang, t, type StorageLike } from './index';
/** Texts of elements marked data-i18n, the document title and <html lang>. */
export function applyStatic(doc: Document = document): void {
  doc.documentElement.lang = htmlLangOf(getLang());
  doc.title = t('doc.title');
  for (const el of doc.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = t(el.dataset['i18n']!);
}
/** Keeps a `?lang=` parameter that is already in the address in step with the choice, so a reload does not undo it. */
function syncUrl(code: string): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('lang')) return;
    url.searchParams.set('lang', code);
    window.history.replaceState(window.history.state, '', url);
  } catch {
    /* no history API: nothing to keep in step */
  }
}
/** A labelled native select; each option is written in its own language. Changing it stores the choice and switches at once. */
export function createLanguageSwitch(mount: HTMLElement, storage: StorageLike | null): HTMLSelectElement {
  const select = h('select', { id: 'lang-select' },
    ...LANGUAGES.map((l) => h('option', { value: l.code, lang: l.htmlLang }, l.nativeName)));
  select.value = getLang();
  select.addEventListener('change', () => {
    const lang = isLang(select.value) ? select.value : 'en';
    saveLang(storage, lang);
    syncUrl(lang);
    setLang(lang);
  });
  mount.append(h('span', { class: 'switch' }, h('label', { for: 'lang-select' }, t('lang.label')), select));
  return select;
}
