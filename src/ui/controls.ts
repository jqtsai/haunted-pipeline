// Controls: Assemble, Step, Run/Pause, Reset, the status line and the shortcut list
// (R5.1..R5.8, R13.5). The forwarding switch is added by setForwardingSwitch (task 21).

import { h } from './dom';
import { t } from './i18n';
import { SHORTCUTS } from './shortcuts';

export type Tone = 'neutral' | 'ok' | 'error' | 'wait';

export interface ControlsView {
  canStep: boolean;
  canRun: boolean;
  running: boolean;
  canReset: boolean;
  status: string;
  tone: Tone;
}

export interface ControlsActions {
  assemble(): void;
  step(): void;
  runOrPause(): void;
  reset(): void;
}

export interface Controls {
  render(view: ControlsView): void;
  /** Slot after the buttons, for the forwarding switch. */
  readonly extra: HTMLElement;
}

export function createControls(mount: HTMLElement, actions: ControlsActions): Controls {
  const assemble = h('button', { type: 'button', onclick: () => actions.assemble() }, t('ctl.assemble'));
  const step = h('button', { type: 'button', onclick: () => actions.step() }, t('ctl.step'));
  const run = h('button', { type: 'button', class: 'primary', onclick: () => actions.runOrPause() }, t('ctl.run'));
  const reset = h('button', { type: 'button', onclick: () => actions.reset() }, t('ctl.reset'));
  const extra = h('div', { class: 'button-row' });
  const status = h('p', { class: 'status-line', id: 'status-line' });
  const shortcuts = h('div', { class: 'shortcuts' },
    h('h3', { id: 'h-shortcuts' }, t('ctl.shortcuts')),
    h('dl', { 'aria-labelledby': 'h-shortcuts' },
      ...SHORTCUTS.flatMap((s) => [h('dt', {}, h('kbd', {}, s.keys)), h('dd', {}, t(s.label))])));

  mount.append(h('div', { class: 'button-row' }, assemble, step, run, reset), extra, status, shortcuts);

  return {
    extra,
    render(v) {
      step.disabled = !v.canStep || v.running;
      run.disabled = !v.canRun && !v.running;
      run.textContent = v.running ? t('ctl.pause') : t('ctl.run');
      run.setAttribute('aria-label', v.running ? t('ctl.pause') : t('ctl.run'));
      reset.disabled = !v.canReset;
      status.textContent = v.status;
      status.dataset['tone'] = v.tone;
    },
  };
}
