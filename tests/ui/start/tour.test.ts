// @vitest-environment jsdom
// v8 requirement 6: every start tour step points at something the start view draws once its setup ran,
// and the tour puts the start view back on close.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mountStartView } from '../../../src/ui/start/view';
import { START_TOUR_STEPS } from '../../../src/ui/tour/steps';
const START = readFileSync(resolve(__dirname, '../../../src/examples/start-loop.s'), 'utf8');
function fresh() {
  document.body.innerHTML = '<main><div id="m"></div></main>';
  return mountStartView(document.getElementById('m')!, { source: START, openFull: () => {}, announce: () => {} });
}
describe('start tour targets', () => {
  it.each(START_TOUR_STEPS)('$id: target exists after its setup', (step) => {
    const view = fresh();
    if (step.setup === 'start-run') view.run(false);
    if (step.setup === 'start-forwarding-on') view.setForwardingOff(false);
    if (step.setup === 'start-forwarding-off') view.setForwardingOff(true);
    expect(document.querySelector(step.target), step.target).not.toBeNull();
  });
  it('the tour run does not move focus; Run does', () => {
    const view = fresh();
    view.run(false);
    expect(document.activeElement).toBe(document.body);
  });
  it('snapshot and restore put back a page that was never run', () => {
    const view = fresh();
    const before = view.snapshot();
    view.setForwardingOff(true);
    expect(document.querySelector('#start-try')!.textContent).toBe('Turn forwarding back on');
    view.restore(before);
    expect(document.querySelector('#start-result')).toBeNull();
    view.restore({ ran: true, forwardingOff: true });
    expect(document.querySelector('#start-try')!.textContent).toBe('Turn forwarding back on');
  });
});
