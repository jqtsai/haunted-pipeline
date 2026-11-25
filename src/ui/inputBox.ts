// Input for syscall 5 (R7.4..R7.6). Accepts one or more signed 32-bit integers separated by
// spaces or commas; invalid text shows a message next to the box and changes nothing.

import { h } from './dom';
import { t, tn } from './i18n';

export { parseIntegers, parseInputLines, type ParsedInput } from './parseInput';
import { parseInputLines } from './parseInput';
export interface InputBox {
  /** textMode: the program waits on syscall 8 or 12, so the whole text is one line. */
  render(view: { awaiting: boolean; pending: number; textMode?: boolean }): void;
  focus(): void;
}

export function createInputBox(mount: HTMLElement, submit: (values: string[]) => void): InputBox {
  let textMode = false;
  const input = h('input', {
    type: 'text',
    id: 'syscall-input',
    inputmode: 'decimal',
    autocomplete: 'off',
    'aria-describedby': 'syscall-input-help syscall-input-message',
  });
  const message = h('p', { id: 'syscall-input-message', class: 'form-message', 'aria-live': 'polite' });
  const help = h('p', { id: 'syscall-input-help', class: 'note' });
  const form = h('form', { class: 'memory-form', novalidate: true },
    h('label', { for: 'syscall-input' }, t('input.label')),
    input,
    h('button', { type: 'submit' }, t('input.submit')));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    // Syscalls 8 and 12 read a line of text; the others read one number per line.
    const parsed = textMode ? { ok: true as const, values: [input.value] } : parseInputLines(input.value);
    if (!parsed.ok) {
      message.textContent = parsed.message;
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    message.textContent = '';
    input.removeAttribute('aria-invalid');
    input.value = '';
    submit(parsed.values);
  });
  mount.append(form, message, help);

  return {
    render({ awaiting, pending, textMode: text = false }) {
      textMode = awaiting && text;
      input.setAttribute('inputmode', textMode ? 'text' : 'decimal');
      help.textContent = awaiting
        ? t(textMode ? 'input.helpWaitingText' : 'input.helpWaiting')
        : pending > 0
          ? t('input.helpQueued', { values: tn('unit.queuedValue', pending) })
          : t('input.helpIdle');
      help.dataset['awaiting'] = String(awaiting);
    },
    focus: () => input.focus(),
  };
}
