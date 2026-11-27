// Forwarding switch and cycle totals (R10.1..R10.4).
//
// The switch is a button with role="switch", a visible "On"/"Off" label and aria-checked.
// Totals cover the whole trace, for the current setting and for both settings side by side,
// plus the "exorcism" summary: how many ghosts forwarding removes and how many cycles it saves.

import { cpi, type PipelineResult } from '../core/pipeline';
import { h } from './dom';
import { t, tn, formatDecimal, formatNumber } from './i18n';
import { uiT } from './i18n/uiCopy';
import { ghostSprite } from './ghosts';

export function createForwardingSwitch(mount: HTMLElement, toggle: () => void): { render(on: boolean): void } {
  const button = h('button', { type: 'button', role: 'switch', id: 'forwarding-switch', 'aria-describedby': 'forwarding-help', onclick: toggle });
  mount.append(
    h('span', { class: 'switch' },
      h('label', { for: 'forwarding-switch' }, t('fwd.label')),
      button),
    h('span', { id: 'forwarding-help', class: 'note' }, uiT('fwd.help')),
  );
  return {
    render(on) {
      button.setAttribute('aria-checked', String(on));
      button.textContent = on ? t('state.On') : t('state.Off');
    },
  };
}

/**
 * "Branch decided in: ID (default) / MEM" (v2 R6). A native select, so it is keyboard operable
 * and announced with its label.
 */
export function createBranchSelect(
  mount: HTMLElement,
  change: (value: 'ID' | 'MEM') => void,
): { render(value: 'ID' | 'MEM'): void } {
  const select = h('select', { id: 'branch-select', 'aria-describedby': 'branch-help' },
    h('option', { value: 'ID' }, t('branch.idDefault')),
    h('option', { value: 'MEM' }, 'MEM'));
  select.addEventListener('change', () => change(select.value === 'MEM' ? 'MEM' : 'ID'));
  mount.append(
    h('span', { class: 'switch' }, h('label', { for: 'branch-select' }, t('branch.label')), select),
    h('span', { id: 'branch-help', class: 'note' },
      uiT('branch.help')));
  return {
    render(value) {
      select.value = value;
    },
  };
}

/**
 * v4 R3.5: "Delayed branching", off by default as in MARS. A native checkbox with a visible label.
 * Changing it changes what the program computes, so the run is discarded.
 */
export function createDelayedSwitch(mount: HTMLElement, change: (on: boolean) => void): { render(on: boolean): void } {
  const box = h('input', { type: 'checkbox', id: 'delayed-check', 'aria-describedby': 'delayed-help' });
  box.addEventListener('change', () => change(box.checked));
  mount.append(
    h('span', { class: 'switch' }, box, h('label', { for: 'delayed-check' }, t('delay.label'))),
    h('span', { id: 'delayed-help', class: 'note' }, uiT('delay.help')));
  return {
    render(on) {
      box.checked = on;
    },
  };
}
export interface TotalsView {
  on: PipelineResult | null;
  off: PipelineResult | null;
  forwarding: boolean;
  finished: boolean;
}

export function exorcismSummary(on: PipelineResult, off: PipelineResult, forwarding: boolean): string {
  const ghosts = off.hazards.length - on.hazards.length;
  const cycles = off.totalCycles - on.totalCycles;
  if (cycles === 0 && ghosts === 0) return t('summary.same');
  return t(forwarding ? 'summary.done' : 'summary.todo', { ghosts: tn('unit.ghost', ghosts), cycles: tn('unit.cycle', cycles) });
}

export function createTotals(mount: HTMLElement): { render(view: TotalsView): string | null } {
  const body = h('div', { class: 'totals' });
  mount.append(body);

  return {
    render({ on, off, forwarding, finished }) {
      if (on === null || off === null || on.instructions === 0) {
        body.replaceChildren(h('p', { class: 'note' }, t('tot.none')));
        return null;
      }
      const cur = forwarding ? on : off;
      const scope = t(finished ? 'tot.whole' : 'tot.sofar');
      const dl = h('dl', { 'aria-label': t('tot.aria', { state: t(forwarding ? 'state.on' : 'state.off') }) },
        h('dt', {}, t('tot.cycles')), h('dd', {}, formatNumber(cur.totalCycles)),
        h('dt', {}, t('tot.instructions')), h('dd', {}, formatNumber(cur.instructions)),
        h('dt', {}, t('tot.stall')), h('dd', {}, formatNumber(cur.stallCycles)),
        h('dt', {}, t('tot.flush')), h('dd', {}, formatNumber(cur.flushCycles)),
        h('dt', {}, t('tot.cpi')), h('dd', {}, formatDecimal(cpi(cur), 2)));
      const row = (label: string, r: PipelineResult, active: boolean) =>
        h('tr', {},
          h('th', { scope: 'row' }, label, active ? t('tot.current') : ''),
          h('td', {}, formatNumber(r.totalCycles)),
          h('td', {}, (formatNumber(r.stallCycles + r.flushCycles))),
          h('td', {}, formatNumber(r.hazards.length)),
          h('td', {}, formatDecimal(cpi(r), 2)));
      const table = h('table', {},
        h('caption', {}, t('tot.caption', { scope })),
        h('thead', {}, h('tr', {},
          h('th', { scope: 'col' }, t('tot.colForwarding')), h('th', { scope: 'col' }, t('tot.colCycles')),
          h('th', { scope: 'col' }, t('tot.colLost')), h('th', { scope: 'col' }, t('tot.colGhosts')), h('th', { scope: 'col' }, t('tot.cpi')))),
        h('tbody', {}, row(t('state.On'), on, forwarding), row(t('state.Off'), off, !forwarding)));
      const diff = off.totalCycles - on.totalCycles;
      const summary = exorcismSummary(on, off, forwarding);
      body.replaceChildren(
        h('p', { class: 'note' }, t('tot.note', { state: t(forwarding ? 'state.on' : 'state.off'), scope })),
        dl,
        h('div', { class: 'scroll-x' }, table),
        h('p', {}, t('tot.diff', { cycles: tn('unit.cycle', diff), off: formatNumber(off.totalCycles), on: formatNumber(on.totalCycles) })),
        h('p', { class: 'exorcism' }, ghostSprite('guide'), h('span', {}, summary)));
      return summary;
    },
  };
}
