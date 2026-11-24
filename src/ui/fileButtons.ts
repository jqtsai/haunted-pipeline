// "Open .s/.asm" button, drag-and-drop onto the editor, and "Download .s" (v3 R6). No network:
// files are read with File.text() and saved through a Blob URL.
import { h } from './dom';
import { t } from './i18n';
import { MAX_FILE_BYTES, validateFile } from './files';
export interface FileDeps {
  getSource(): string;
  /** Replaces the editor text. */
  load(text: string, name: string): void;
  announce(message: string): void;
  announceError(message: string): void;
}
export function createFileControls(mount: HTMLElement, dropTarget: HTMLElement, deps: FileDeps): void {
  const status = h('p', { class: 'note', id: 'file-status' });
  const input = h('input', { type: 'file', id: 'file-input', accept: '.s,.asm,.txt,text/plain', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });
  const open = h('button', { type: 'button', id: 'open-file', onclick: () => input.click() }, t('file.open'));
  const save = h('button', { type: 'button', id: 'download-file', onclick: download }, t('file.download'));
  mount.append(h('div', { class: 'button-row' }, open, save, input), status);
  input.addEventListener('change', () => {
    const f = input.files?.[0];
    input.value = '';
    if (f !== undefined) void read(f);
  });
  dropTarget.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types.includes('Files') !== true) return;
    e.preventDefault();
    dropTarget.classList.add('is-dropping');
  });
  dropTarget.addEventListener('dragleave', () => dropTarget.classList.remove('is-dropping'));
  dropTarget.addEventListener('drop', (e) => {
    dropTarget.classList.remove('is-dropping');
    const f = e.dataTransfer?.files[0];
    if (f === undefined) return;
    e.preventDefault();
    void read(f);
  });
  async function read(file: File): Promise<void> {
    const fail = (reason: string): void => {
      status.textContent = reason;
      deps.announceError(reason);
    };
    if (file.size > MAX_FILE_BYTES) return fail(validateFileReason(file.name, file.size));
    let text: string;
    try {
      text = await file.text();
    } catch {
      return fail(t('file.unreadable', { name: file.name }));
    }
    const check = validateFile(file.name, file.size, text);
    if (!check.ok) return fail(check.reason);
    deps.load(check.text, file.name);
    status.textContent = t('file.opened', { name: file.name });
    deps.announce(t('file.openedAnnounce', { name: file.name }));
  }
  function validateFileReason(name: string, size: number): string {
    const r = validateFile(name, size, '');
    return r.ok ? `"${name}" is too large.` : r.reason;
  }
  function download(): void {
    const url = URL.createObjectURL(new Blob([deps.getSource()], { type: 'text/plain;charset=utf-8' }));
    const a = h('a', { href: url, download: 'program.s' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    status.textContent = t('file.downloaded');
    deps.announce(t('file.downloaded'));
  }
}
