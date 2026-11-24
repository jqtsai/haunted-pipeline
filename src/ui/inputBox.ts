// Input for syscall 5 (R7.4..R7.6). Accepts one or more signed 32-bit integers separated by
// spaces or commas; invalid text shows a message next to the box and changes nothing.

import { h, plural } from './dom';

export { parseIntegers, type ParsedInput } from './parseInput';
import { parseIntegers } from './parseInput';
export interface InputBox {
  render(view: { awaiting: boolean; pending: number }): void;
  focus(): void;
}

export function createInputBox(mount: HTMLElement, submit: (values: number[]) => void): InputBox {
  const input = h('input', {
    type: 'text',
    id: 'syscall-input',
    inputmode: 'numeric',
    autocomplete: 'off',
    'aria-describedby': 'syscall-input-help syscall-input-message',
  });
  const message = h('p', { id: 'syscall-input-message', class: 'form-message', 'aria-live': 'polite' });
  const help = h('p', { id: 'syscall-input-help', class: 'note' });
  const form = h('form', { class: 'memory-form', novalidate: true },
    h('label', { for: 'syscall-input' }, 'Input for syscall 5'),
    input,
    h('button', { type: 'submit' }, 'Submit'));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const parsed = parseIntegers(input.value);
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
    render({ awaiting, pending }) {
      help.textContent = awaiting
        ? 'The program is waiting for an integer (syscall 5). Several values can be typed at once, separated by spaces.'
        : pending > 0
          ? `${plural(pending, 'value')} queued for syscall 5.`
          : 'Values typed here are read by syscall 5. You can queue them before running.';
      help.dataset['awaiting'] = String(awaiting);
    },
    focus: () => input.focus(),
  };
}
