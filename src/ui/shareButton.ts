// "Share link" button (v2 R8): puts the editor text in the URL hash, shows the link in a read-only
// box and tries to copy it. The result is announced through a status paragraph.
import { h } from './dom';
import { t, formatNumber } from './i18n';
import { encodeShare, LONG_LINK_CHARS, shareSupported, shareUrl } from './share';

export function createShareControl(mount: HTMLElement, getSource: () => string): void {
  const status = h('p', { class: 'note', role: 'status' });
  const box = h('input', { type: 'text', readonly: true, id: 'share-url', class: 'share-url', hidden: true, 'aria-label': t('share.button') });
  const button = h('button', { type: 'button', id: 'share-button', onclick: () => void share() }, t('share.button'));
  mount.append(h('div', { class: 'button-row' }, button, box), status);
  if (!shareSupported()) {
    button.disabled = true;
    status.textContent = t('share.unsupported');
  }

  async function share(): Promise<void> {
    try {
      const url = shareUrl(window.location.href, await encodeShare(getSource()));
      history.replaceState(null, '', url);
      box.hidden = false;
      box.value = url;
      box.select();
      let copied = false;
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {
        /* no clipboard permission: the link stays selected for Ctrl+C */
      }
      const long = url.length > LONG_LINK_CHARS ? t('share.long', { n: formatNumber(url.length) }) : '';
      status.textContent = t(copied ? 'share.copied' : 'share.ready') + long;
    } catch (e) {
      status.textContent = e instanceof Error ? e.message : t('share.failed');
    }
  }
}
