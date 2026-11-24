// Live regions for status and errors (R13.10). Polite for status changes, assertive for errors.

export interface Announcer {
  status(message: string): void;
  error(message: string): void;
}

export function createAnnouncer(politeEl: HTMLElement, assertiveEl: HTMLElement): Announcer {
  // Clearing first makes screen readers announce a repeated message again.
  const say = (el: HTMLElement, message: string): void => {
    el.textContent = '';
    queueMicrotask(() => {
      el.textContent = message;
    });
  };
  return {
    status: (m) => say(politeEl, m),
    error: (m) => say(assertiveEl, m),
  };
}
