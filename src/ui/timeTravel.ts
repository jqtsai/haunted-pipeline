// Time-travel control (v4 R1): Start, Back, Forward, End, a cycle slider, "Go to cycle" and "Live".
//
// Keyboard (R1.5, accessibility.md "Single-key shortcuts are not used"): the native range input
// already moves on Left/Right/Home/End. The buttons of the group handle the same keys while one of
// them has focus. Nothing is bound at document level.
import type { StageSlot } from '../core/pipeline/moment';
import { h } from './dom';
import { t } from './i18n';
import { uiT } from './i18n/uiCopy';

export interface TimeTravelView {
  /** Last cycle of the run, or 0 when there is nothing to travel through. */
  total: number;
  /** Viewed cycle, or null when following the live machine (shown as the last cycle). */
  cycle: number | null;
  retired: number;
  instructions: number;
  stages: StageSlot[] | null;
  /** Source line of a dynamic instruction. */
  lineOf: (seq: number) => number;
}
export interface TimeTravelActions {
  go(cycle: number): void;
  live(): void;
}
export function createTimeTravel(mount: HTMLElement, actions: TimeTravelActions): { render(view: TimeTravelView): void } {
  let total = 0;
  let current = 0;
  const go = (c: number): void => {
    if (total === 0) return;
    actions.go(Math.min(total, Math.max(0, c)));
  };
  const start = h('button', { type: 'button', id: 'tt-start', onclick: () => go(0) }, t('tt.start'));
  const back = h('button', { type: 'button', id: 'tt-back', onclick: () => go(current - 1) }, t('tt.back'));
  const fwd = h('button', { type: 'button', id: 'tt-forward', onclick: () => go(current + 1) }, t('tt.forward'));
  const end = h('button', { type: 'button', id: 'tt-end', onclick: () => go(total) }, t('tt.end'));
  const live = h('button', { type: 'button', id: 'tt-live', onclick: () => actions.live() }, t('tt.live'));
  const slider = h('input', { type: 'range', id: 'tt-slider', min: 0, max: 0, step: 1, value: 0, 'aria-describedby': 'tt-help' });
  slider.addEventListener('input', () => go(Number(slider.value)));
  const number = h('input', { type: 'number', id: 'tt-number', min: 0, max: 0, step: 1, inputmode: 'numeric' });
  const form = h('form', { class: 'memory-form tt-go', novalidate: true },
    h('label', { for: 'tt-number' }, t('tt.goLabel')), number, h('button', { type: 'submit' }, t('tt.go')));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = Number(number.value);
    if (number.value.trim() !== '' && Number.isInteger(v)) go(v);
  });
  const position = h('p', { class: 'tt-position', id: 'tt-position' });
  // Solid frame + text: the column being viewed (the tour's area frame is dashed and says "Tour area").
  const nowChip = h('span', { class: 'now-chip', id: 'tt-now-chip' });
  const positionText = h('span', { class: 'tt-position-text' });
  position.append(nowChip, positionText);
  const stagesList = h('ol', { class: 'tt-stages', 'aria-label': t('tt.stagesLabel') });
  const group = h('div', { class: 'button-row tt-buttons', role: 'group', 'aria-label': t('tt.groupLabel') }, start, back, fwd, end, live);
  group.addEventListener('keydown', (e) => {
    if (!(e.target instanceof HTMLButtonElement)) return;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => go(current - 1),
      ArrowRight: () => go(current + 1),
      Home: () => go(0),
      End: () => go(total),
    };
    const move = moves[e.key];
    if (move === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    move();
  });
  // Buttons, slider and "Go to cycle" share the top rows; the viewed cycle and the IF..WB summary sit
  // right under them, directly above the timeline, so all of it fits one 1280x720 screen.
  mount.append(
    h('p', { class: 'note', id: 'tt-help' }, uiT('tt.help')),
    h('div', { class: 'tt-bar' },
      group,
      h('div', { class: 'tt-slider-row' }, h('label', { for: 'tt-slider' }, t('tt.slider')), slider),
      form),
    h('div', { class: 'tt-summary' }, position, stagesList),
  );
  return {
    render(v) {
      total = v.total;
      current = v.cycle ?? v.total;
      const none = v.total === 0;
      for (const b of [start, back, fwd, end]) b.disabled = none;
      start.disabled ||= current === 0;
      back.disabled ||= current === 0;
      fwd.disabled ||= current >= total;
      end.disabled ||= current >= total;
      live.disabled = v.cycle === null;
      slider.disabled = none;
      number.disabled = none;
      slider.max = String(total);
      number.max = String(total);
      slider.value = String(current);
      slider.setAttribute('aria-valuetext', t('tt.valueText', { n: current, total }));
      if (document.activeElement !== number) number.value = none ? '' : String(current);
      nowChip.textContent = none ? '' : t('tl.nowLabel', { n: current });
      nowChip.hidden = none;
      positionText.textContent = none
        ? t('tt.empty')
        : t(v.cycle === null ? 'tt.positionLive' : 'tt.position', { n: current, total, retired: v.retired, instructions: v.instructions });
      stagesList.replaceChildren(...(v.stages ?? []).map((s) => h('li', {},
        h('span', { class: 'tt-stage' }, s.stage),
        s.seq === null
          ? (s.flushed ? t('stage.flush') : t('tt.bubble'))
          : `${t('tt.line', { line: v.lineOf(s.seq) })}${s.stalled ? ` (${t('stage.stall')})` : ''}`)));
    },
  };
}
