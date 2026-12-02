// Guided tour (v3 R1). A non-modal dialog card fixed at the bottom of the viewport, plus an
// outline on the highlighted panel. Next (Enter / Right arrow), Back (Left arrow), Esc closes.
// Setup actions go through TourHost so this file knows nothing about the store.
import { h } from '../dom';
import { t } from '../i18n';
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
export interface TourOptions {
  /** Text of a step key such as `tour.program.title`. Default: the main catalogue. */
  text?: (key: string) => string;
  /**
   * v8: on the last step the main button runs this instead of Done. The card closes without restoring the
   * host's state or moving focus to the button, because the action replaces the page (the start view).
   */
  finish?: { label: () => string; run: () => void };
}
export function createTour(button: HTMLElement, host: TourHost, steps: readonly TourStep[] = TOUR_STEPS, opts: TourOptions = {}): Tour {
  const text = opts.text ?? ((key: string) => t(key));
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
  function teardown(): void {
    token++;
    document.removeEventListener('keydown', onEscape, true);
    card?.remove();
    card = null;
    document.body.classList.remove('tour-open');
    setHighlight(null);
    button.setAttribute('aria-expanded', 'false');
  }
  function finish(): void {
    if (card === null || opts.finish === undefined) return;
    teardown();
    opts.finish.run();
  }
  function close(): void {
    if (card === null) return;
    teardown();
    host.restore();
    host.announce(t('tour.closed'));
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
    highlighted?.querySelector(':scope > .tour-area-label')?.remove();
    highlighted = el;
    el?.classList.add('tour-highlight');
    // Dashed frame + this text: "the area the tour is describing". The viewed cycle column uses a solid frame.
    el?.prepend(h('span', { class: 'tour-area-label' }, t('tour.areaLabel')));
  }
  async function show(): Promise<void> {
    if (card === null) return;
    const mine = ++token;
    const step = steps[index]!;
    const last = index === steps.length - 1;
    const handOver = last && opts.finish !== undefined;
    const next = h('button', { type: 'button', id: 'tour-next', onclick: () => (handOver ? finish() : last ? close() : go(nextIndex(index, steps.length))) },
      handOver ? opts.finish!.label() : t(last ? 'tour.done' : 'tour.next'));
    const back = h('button', { type: 'button', id: 'tour-back', onclick: () => go(prevIndex(index)) }, t('tour.back'));
    if (index === 0) back.disabled = true;
    const hadFocus = card.contains(document.activeElement) || document.activeElement === button;
    card.replaceChildren(
      h('p', { class: 'tour-count' }, t('tour.count', { i: index + 1, n: steps.length })),
      h('h2', { id: 'tour-title' }, text(`tour.${step.id}.title`)),
      h('p', { id: 'tour-caption' }, text(`tour.${step.id}.caption`)),
      h('div', { class: 'button-row' }, back, next, h('button', { type: 'button', id: 'tour-close', onclick: close }, t('tour.close'))));
    if (hadFocus) next.focus();
    await host.setup(step.setup);
    if (mine !== token) return;
    // After the setup, so the announcement is not replaced by the run's own status message.
    host.announce(t('tour.announce', { i: index + 1, n: steps.length, title: text(`tour.${step.id}.title`), caption: text(`tour.${step.id}.caption`) }));
    const target = document.querySelector(step.target);
    setHighlight(target);
    // v6 R2.5: a collapsed panel is opened so the step shows what it talks about.
    const details = target?.querySelector<HTMLDetailsElement>(':scope > details.disclosure');
    if (details != null) details.open = true;
    target?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
  return tour;
}
