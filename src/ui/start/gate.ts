// When the start view is shown (v8). Pure, so every case is unit-tested.
// Shown on a first visit: no share link, no `?full=1`, no stored choice for the full simulator.
// `?start=1` (the link back from the full simulator) always shows it and forgets the stored choice.
// Recording (`?record=1`) keeps the full view until the v8 recording task changes it.
export const VIEW_KEY = 'haunted-pipeline.view';
export interface GateInput {
  search: string;
  hash: string;
  /** Stored value of VIEW_KEY, or null. */
  stored: string | null;
  recording: boolean;
  /** Whether the hash holds a share link payload. */
  hasShare: boolean;
}
const flag = (search: string, name: string): boolean => {
  try {
    return new URLSearchParams(search).getAll(name).includes('1');
  } catch {
    return false;
  }
};
/** `?start=1` is the "Back to the start page" link from the full simulator. */
export const wantsStart = (search: string): boolean => flag(search, 'start');
export function showStartView(i: GateInput): boolean {
  if (i.recording) return false;
  if (wantsStart(i.search)) return true; // the explicit link wins over a stored choice
  if (i.hasShare || flag(i.search, 'full')) return false;
  return i.stored !== 'full';
}
/** Address of the "Back to the start page" link: the current page with start=1, without full=1 or a share link. */
export function startHref(href: string): string {
  const url = new URL(href);
  url.searchParams.delete('full');
  url.searchParams.set('start', '1');
  url.hash = '';
  return url.toString();
}
/** The address to show once the start view is open: start=1 is removed so a reload behaves like a normal visit. */
export function withoutStartFlag(href: string): string {
  const url = new URL(href);
  url.searchParams.delete('start');
  return url.toString();
}
