// Forwarding switch and cycle totals (R10.1..R10.4).
//
// The switch is a button with role="switch", a visible "On"/"Off" label and aria-checked.
// Totals cover the whole trace, for the current setting and for both settings side by side,
// plus the "exorcism" summary: how many ghosts forwarding removes and how many cycles it saves.

import { cpi, type PipelineResult } from '../core/pipeline';
import { h, plural } from './dom';

export function createForwardingSwitch(mount: HTMLElement, toggle: () => void): { render(on: boolean): void } {
  const button = h('button', { type: 'button', role: 'switch', id: 'forwarding-switch', 'aria-describedby': 'forwarding-help', onclick: toggle });
  mount.append(
    h('span', { class: 'switch' },
      h('label', { for: 'forwarding-switch' }, 'Forwarding'),
      button),
    h('span', { id: 'forwarding-help', class: 'note' }, 'EX/MEM → EX and MEM/WB → EX. Changes timing only, never results.'),
  );
  return {
    render(on) {
      button.setAttribute('aria-checked', String(on));
      button.textContent = on ? 'On' : 'Off';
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
    h('option', { value: 'ID' }, 'ID (default)'),
    h('option', { value: 'MEM' }, 'MEM'));
  select.addEventListener('change', () => change(select.value === 'MEM' ? 'MEM' : 'ID'));
  mount.append(
    h('span', { class: 'switch' }, h('label', { for: 'branch-select' }, 'Branch decided in'), select),
    h('span', { id: 'branch-help', class: 'note' },
      'ID: 1 flushed instruction on a taken branch or jump. MEM: 3 flushed instructions, and branches read their registers in EX.'));
  return {
    render(value) {
      select.value = value;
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
  if (cycles === 0 && ghosts === 0) return 'Forwarding makes no difference for this program.';
  const what = `${plural(ghosts, 'ghost')} and ${forwarding ? 'saved' : 'save'} ${plural(cycles, 'cycle')}`;
  return forwarding ? `Forwarding exorcised ${what}.` : `Turn forwarding on to exorcise ${what}.`;
}

export function createTotals(mount: HTMLElement): { render(view: TotalsView): string | null } {
  const body = h('div', { class: 'totals' });
  mount.append(body);

  return {
    render({ on, off, forwarding, finished }) {
      if (on === null || off === null || on.instructions === 0) {
        body.replaceChildren(h('p', { class: 'note' }, 'Cycle counts appear after the first instruction runs.'));
        return null;
      }
      const cur = forwarding ? on : off;
      const scope = finished ? 'for the whole run' : 'so far';
      const dl = h('dl', { 'aria-label': `Totals with forwarding ${forwarding ? 'on' : 'off'}` },
        h('dt', {}, 'Total cycles'), h('dd', {}, cur.totalCycles.toLocaleString('en-US')),
        h('dt', {}, 'Instructions'), h('dd', {}, cur.instructions.toLocaleString('en-US')),
        h('dt', {}, 'Stall cycles'), h('dd', {}, cur.stallCycles.toLocaleString('en-US')),
        h('dt', {}, 'Flush cycles'), h('dd', {}, cur.flushCycles.toLocaleString('en-US')),
        h('dt', {}, 'CPI'), h('dd', {}, cpi(cur).toFixed(2)));
      const row = (label: string, r: PipelineResult, active: boolean) =>
        h('tr', {},
          h('th', { scope: 'row' }, label, active ? ' (current)' : ''),
          h('td', {}, r.totalCycles.toLocaleString('en-US')),
          h('td', {}, (r.stallCycles + r.flushCycles).toLocaleString('en-US')),
          h('td', {}, r.hazards.length.toLocaleString('en-US')),
          h('td', {}, cpi(r).toFixed(2)));
      const table = h('table', {},
        h('caption', {}, `Both settings, ${scope}`),
        h('thead', {}, h('tr', {},
          h('th', { scope: 'col' }, 'Forwarding'), h('th', { scope: 'col' }, 'Cycles'),
          h('th', { scope: 'col' }, 'Lost'), h('th', { scope: 'col' }, 'Ghosts'), h('th', { scope: 'col' }, 'CPI'))),
        h('tbody', {}, row('On', on, forwarding), row('Off', off, !forwarding)));
      const diff = off.totalCycles - on.totalCycles;
      const summary = exorcismSummary(on, off, forwarding);
      body.replaceChildren(
        h('p', { class: 'note' }, `With forwarding ${forwarding ? 'on' : 'off'}, ${scope}. Totals = instructions + 4 + stall and flush cycles.`),
        dl,
        h('div', { class: 'scroll-x' }, table),
        h('p', {}, `Difference: ${plural(diff, 'cycle')} (${off.totalCycles.toLocaleString('en-US')} without forwarding, ${on.totalCycles.toLocaleString('en-US')} with).`),
        h('p', { class: 'exorcism' }, '👻 ', summary));
      return summary;
    },
  };
}
