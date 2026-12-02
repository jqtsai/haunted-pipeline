// @vitest-environment jsdom
// v8 requirement 6, rewritten for the v9 plain page (v9 requirement 5): every start tour step points at something
// the start view draws once its setup ran, and the tour puts the start view back on close.
import { describe, expect, it } from 'vitest';
import { START_SOURCE } from '../../../src/examples';
import { mountStartView } from '../../../src/ui/start/view';
import { START_TOUR_STEPS } from '../../../src/ui/tour/steps';
function fresh() {
  document.body.innerHTML = '<main><div id="m"></div></main>';
  return mountStartView(document.getElementById('m')!, { source: START_SOURCE, openFull: () => {}, announce: () => {} });
}
describe('start tour targets', () => {
  it.each(START_TOUR_STEPS)('$id: target exists after its setup', (step) => {
    const view = fresh();
    if (step.setup === 'start-run') view.run(false);
    if (step.setup === 'start-room') view.showRoom(2);
    expect(document.querySelector(step.target), step.target).not.toBeNull();
  });
  it('the tour run does not move focus; Run does', () => {
    const view = fresh();
    view.run(false);
    expect(document.activeElement).toBe(document.body);
  });
  it('snapshot and restore put back a page that was never run, and a moved page', () => {
    const view = fresh();
    const before = view.snapshot();
    expect(before).toEqual({ ran: false, swapped: false });
    view.run(false);
    document.querySelector<HTMLElement>('#start-fix')!.click();
    expect(document.querySelector('#start-fix')!.textContent).toBe('Put it back');
    const moved = view.snapshot();
    expect(moved).toEqual({ ran: true, swapped: true });
    view.restore(before);
    expect(document.querySelector('#start-result')).toBeNull();
    view.restore(moved);
    expect(document.querySelector('#start-fix')!.textContent).toBe('Put it back');
    expect(document.querySelectorAll('.start-moved')).toHaveLength(2);
  });
  it('the rooms stop shows room 2 and a later Run setup brings the start view back; restore puts back the first state', () => {
    const view = fresh();
    const before = view.snapshot();
    view.showRoom(2);
    expect(document.querySelector('#room-h')!.textContent).toContain('Room 2 of 3');
    expect(view.snapshot().room).toBe(2);
    view.run(false);
    expect(document.querySelector('#room-h')).toBeNull();
    expect(document.querySelector('#start-result')).not.toBeNull();
    view.showRoom(2);
    view.restore(before);
    expect(document.querySelector('#room-h')).toBeNull();
    expect(document.querySelector('#start-run')).not.toBeNull();
    expect(view.snapshot()).toEqual({ ran: false, swapped: false });
  });
});
