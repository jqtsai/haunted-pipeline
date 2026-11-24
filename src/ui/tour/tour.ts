// Guided tour (v3 R1). A non-modal dialog card fixed at the bottom of the viewport, plus an
// outline on the highlighted panel. Next (Enter / Right arrow), Back (Left arrow), Esc closes.
// Setup actions go through TourHost so this file knows nothing about the store.
import { h } from '../dom';
import { nextIndex, prevIndex, TOUR_STEPS, type TourSetup, type TourStep } from './steps';
export interface TourHost {
  /** Called when the tour opens: remember what to restore. */
  begin(): void;
  /** Puts the user's own source and settings back. */
  restore(): void;
  setup(kind: TourSetup): Promise<void>;
  announce(message: string): void;
}
export interface Tour {
  open(): void;
  close(): void;
  readonly isOpen: boolean;
}
export const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export function createTour(button: HTMLElement, host: TourHost, steps: readonly TourStep[] = TOUR_STEPS): Tour {
  let card: HTMLElement | null = null;
  let index = 0;
  let highlighted: Element | null = null;
  let token = 0; // ignores setup results that arrive after the step changed
  const tour: Tour = {
    open,
    close,
    get isOpen() {
      return card !== null;
    },
  };
  button.addEventListener('click', () => (card === null ? open() : close()));
  function open(): void {
    if (card !== null) return;
    host.begin();
    index = 0;
    card = h('div', { class: 'tour-card', role: 'dialog', 'aria-labelledby': 'tour-title', 'aria-describedby': 'tour-caption', id: 'tour-card' });
    card.addEventListener('keydown', onCardKey);
    document.body.append(card);
    document.body.classList.add('tour-open');
    document.addEventListener('keydown', onEscape, true);
    button.setAttribute('aria-expanded', 'true');
    void show();
  }
  function close(): void {
    if (card === null) return;
    token++;
    document.removeEventListener('keydown', onEscape, true);
    card.remove();
    card = null;
    document.body.classList.remove('tour-open');
    setHighlight(null);
    button.setAttribute('aria-expanded', 'false');
    host.restore();
    host.announce('Tour closed.');
    button.focus();
  }
  function onEscape(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }
  function onCardKey(e: KeyboardEvent): void {
    if (e.key === 'ArrowRight') go(nextIndex(index, steps.length));
    else if (e.key === 'ArrowLeft') go(prevIndex(index));
    else return;
    e.preventDefault();
  }
  function go(i: number): void {
    if (i === index) return;
    index = i;
    void show();
  }
  function setHighlight(el: Element | null): void {
    highlighted?.classList.remove('tour-highlight');
    highlighted = el;
    el?.classList.add('tour-highlight');
  }
  async function show(): Promise<void> {
    if (card === null) return;
    const mine = ++token;
    const step = steps[index]!;
    const last = index === steps.length - 1;
    const next = h('button', { type: 'button', class: 'primary', id: 'tour-next', onclick: () => (last ? close() : go(nextIndex(index, steps.length))) }, last ? 'Done' : 'Next');
    const back = h('button', { type: 'button', id: 'tour-back', onclick: () => go(prevIndex(index)) }, 'Back');
    if (index === 0) back.disabled = true;
    const hadFocus = card.contains(document.activeElement) || document.activeElement === button;
    card.replaceChildren(
      h('p', { class: 'tour-count' }, `Step ${index + 1} of ${steps.length}`),
      h('h2', { id: 'tour-title' }, step.title),
      h('p', { id: 'tour-caption' }, step.caption),
      h('div', { class: 'button-row' }, back, next, h('button', { type: 'button', id: 'tour-close', onclick: close }, 'Close (Esc)')));
    if (hadFocus) next.focus();
    await host.setup(step.setup);
    if (mine !== token) return;
    // After the setup, so the announcement is not replaced by the run's own status message.
    host.announce(`Step ${index + 1} of ${steps.length}: ${step.title}. ${step.caption}`);
    const target = document.querySelector(step.target);
    setHighlight(target);
    target?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
  return tour;
}
