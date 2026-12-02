// Browser entry point.
import './theme.css';
import { applyTokens } from './tokens';
import { mountApp, type App } from './app';
import { createChallengesPanel } from './challenges';
import { createExamplesPicker } from './examplesPicker';
import { browserStorage } from './progress';
import { decodeShare, payloadFromHash } from './share';
import { createShareControl } from './shareButton';
import { ghostSprite } from './ghosts';
import { byId, h } from './dom';
import { DEFAULT_EXAMPLE_ID, EXAMPLES, findExample } from '../examples';
import { CHALLENGES } from '../examples/challenges';
import { findCacheChallenge } from '../examples/cacheChallenges';
import { registerServiceWorker } from './pwa';
import { firstRecordingCodeLine, parseRecordMode } from './record';
import type { CacheConfig } from '../core/cache';
import type { PredictorConfig } from '../core/pipeline';
import { createFileControls } from './fileButtons';
import { START_SOURCE } from '../examples';
import { showStartView, startHref, VIEW_KEY, wantsStart, withoutStartFlag } from './start/gate';
import { sT, type StartKey } from './start/copy';
import { mountStartView, type StartView } from './start/view';
import { roomFromSearch } from './start/rooms';
import { createAnnouncer } from './announcer';
import { createTour, type Tour, type TourHost } from './tour/tour';
import { START_TOUR_STEPS } from './tour/steps';
import { onLangChange, setLang, storedLang, t } from './i18n';
import { detectLang } from './i18n/detect';
import { applyStatic, createLanguageSwitch } from './i18n/apply';
const storage = browserStorage();
// v5 R1.4: ?lang=, then the stored choice, then the browser languages, then English.
setLang(detectLang({ search: window.location.search, stored: storedLang(storage), browser: navigator.languages }));
applyTokens(document.documentElement);
// v4 R9.2: ?record=1 fixes the layout to 1280 x 720 for screen recording.
const recording = parseRecordMode(window.location.search);
if (recording) document.documentElement.classList.add('record');
registerServiceWorker();
byId('brand-ghost').append(ghostSprite('decorative'));
const hintFor = (id: string): string => t('hint.example', { title: t(`example.${id}.title`) });
// R12.7: first visit starts with the loop sum example and a hint.
const first = findExample(DEFAULT_EXAMPLE_ID)!;
/** v2 R8: a share link in the URL hash replaces the default example. A bad link falls back to it. */
async function initialProgram(): Promise<{ source: string; hint: string }> {
  const fallback = { source: first.source, hint: hintFor(first.id) };
  // v6 R4.1: a recording always starts from the default example, so the first frame never depends on the address.
  if (recording) return fallback;
  const payload = payloadFromHash(window.location.hash);
  if (payload === null) return fallback;
  try {
    return { source: await decodeShare(payload), hint: t('hint.shareLoaded') };
  } catch (e) {
    const why = e instanceof Error ? e.message : t('hint.shareUnreadable');
    return { source: first.source, hint: t('hint.shareFailed', { why }) };
  }
}
/** Panels whose contents are built by script. Replaced by an empty clone on a language change, which also drops their listeners. */
const MOUNTS = ['examples-mount', 'tour-mount', 'lang-mount', 'files-mount', 'share-mount', 'editor-mount', 'errors-mount', 'controls-mount',
  'registers-mount', 'fpregisters-mount', 'memory-mount', 'console-mount', 'totals-mount', 'timetravel-mount', 'timeline-mount', 'hazards-mount', 'predictor-mount', 'cache-mount', 'challenges-mount'];
function freshMounts(): void {
  for (const id of MOUNTS) {
    const old = byId(id);
    old.replaceWith(old.cloneNode(false));
  }
}
let app: App | null = null;
let tour: Tour | null = null;
/** Builds every panel in the current language. `carry` keeps the program and the pipeline settings across a language change. */
function build(source: string, hint: string | null, carry: { challengeActive: boolean; forwarding: boolean; branchResolution: 'ID' | 'MEM'; delayed: boolean; cacheOn: boolean; cacheConfig: CacheConfig; predictor: PredictorConfig } | null): void {
  applyStatic();
  const a = mountApp(source, hint);
  app = a;
  if (recording) {
    const editor = byId<HTMLTextAreaElement>('editor-input');
    const lineHeight = Number.parseFloat(getComputedStyle(editor).lineHeight) || 24;
    editor.scrollTop = Math.max(0, (firstRecordingCodeLine(source) - 1) * lineHeight);
    editor.scrollLeft = 0;
    editor.dispatchEvent(new Event('scroll'));
  }
  if (carry !== null) {
    a.setForwarding(carry.forwarding);
    a.store.set({ branchResolution: carry.branchResolution, delayed: carry.delayed, challengeActive: carry.challengeActive, cacheOn: carry.cacheOn, cacheConfig: carry.cacheConfig, predictor: carry.predictor });
  }
  createExamplesPicker(byId('examples-mount'), EXAMPLES, (e) => a.loadSource(e.source, hintFor(e.id)));
  createFileControls(byId('files-mount'), byId('editor-mount'), {
    getSource: () => a.store.get().source,
    load: (text, name) => a.loadSource(text, t('hint.opened', { name })),
    announce: (m) => a.announce(m),
    announceError: (m) => a.announceError(m),
  });
  createShareControl(byId('share-mount'), () => a.store.get().source);
  createChallengesPanel(byId('challenges-mount'), {
    levels: CHALLENGES,
    storage,
    getSource: () => a.store.get().source,
    loadLevel: (level) => a.loadSource(level.source, t('hint.level', { title: t(`challenge.${level.id}.title`), goal: t(`challenge.${level.id}.goal`) }), true),
  });
  // v3 R1: guided tour. The host puts the user's program and forwarding setting back when it ends.
  const tourButton = h('button', { type: 'button', id: 'tour-button', class: 'tour-button', 'aria-controls': 'tour-card', 'aria-expanded': 'false' }, t('tour.button'));
  byId('tour-mount').append(tourButton);
  let saved: { source: string; forwarding: boolean; predictor: PredictorConfig; cacheOn: boolean; cacheConfig: CacheConfig; cycle: number | null } | null = null;
  const tourHost: TourHost = {
    begin: () => {
      const s = a.store.get();
      saved = { source: s.source, forwarding: s.forwarding, predictor: s.predictor, cacheOn: s.cacheOn, cacheConfig: s.cacheConfig, cycle: s.cycle };
    },
    restore: () => {
      if (saved === null) return;
      a.setForwarding(saved.forwarding);
      if (a.store.get().source !== saved.source) a.loadSource(saved.source);
      a.store.set({ predictor: saved.predictor, cacheOn: saved.cacheOn, cacheConfig: saved.cacheConfig, cycle: saved.cycle });
      saved = null;
    },
    announce: (m) => a.announce(m),
    async setup(kind) {
      const example = (id: string): void => {
        const e = findExample(id);
        if (e !== undefined && a.store.get().source !== e.source) a.loadSource(e.source, hintFor(e.id));
      };
      switch (kind) {
        case 'default-example':
          example(DEFAULT_EXAMPLE_ID);
          break;
        case 'run-forwarding-off':
          example(DEFAULT_EXAMPLE_ID);
          a.setForwarding(false);
          await a.runToEnd();
          break;
        case 'show-ghost':
          a.selectFirstGhost();
          break;
        case 'forwarding-on':
          a.setForwarding(true);
          break;
        case 'load-use-example':
          example('load-use');
          a.setForwarding(true);
          await a.runToEnd();
          break;
        case 'challenge':
          document.querySelector<HTMLButtonElement>('#challenges-mount .challenge-list button')?.click();
          break;
        case 'time-travel': {
          // A cycle in the middle of the run, so the panels show an earlier moment.
          const total = Number(document.querySelector<HTMLInputElement>('#tt-slider')?.max ?? '0');
          a.store.set({ cycle: Math.floor(total / 2) });
          break;
        }
        case 'predictor':
          a.store.set({ cycle: null, predictor: { kind: '2bit', entries: 16 } });
          break;
        case 'fp-example':
          example('fp-average');
          await a.runToEnd();
          break;
        case 'cache-level': {
          const level = findCacheChallenge('cache-2-copy');
          if (level !== undefined) {
            a.loadSource(level.source, t('hint.level', { title: t(`cc.${level.id}.title`), goal: t(`cc.${level.id}.goal`) }));
            a.store.set({ cacheOn: true, cacheConfig: level.cache });
            await a.runToEnd();
          }
          break;
        }
        case 'none':
          break;
      }
    },
  };
  tour = createTour(tourButton, tourHost);
  // v8: the way back to the start view. A plain link, so it also works in a new tab.
  byId('tour-mount').append(h('a', { id: 'back-to-start', class: 'back-to-start', href: startHref(window.location.href) }, sT('backToStart')));
  createLanguageSwitch(byId('lang-mount'), storage);
}
// v8: a first visit (no share link, no ?full=1, no stored choice) starts on the short start view.
let startView: StartView | null = null;
function storedView(): string | null {
  try {
    return storage?.getItem(VIEW_KEY) ?? null;
  } catch {
    return null;
  }
}
function enterStart(): void {
  if (wantsStart(window.location.search)) {
    try {
      storage?.setItem(VIEW_KEY, 'start'); // anything but 'full' shows the start view again
    } catch {
      /* storage blocked: nothing was stored either */
    }
    try {
      window.history.replaceState(window.history.state, '', withoutStartFlag(window.location.href));
    } catch {
      /* no history API: the flag just stays in the address */
    }
  }
  document.documentElement.classList.add('start-mode');
  // Built here, not in index.html: the full simulator's page keeps exactly one main and its own skip links.
  const skip = h('a', { class: 'skip-link', id: 'skip-start', href: '#start-example' });
  document.body.prepend(skip);
  byId('main').before(h('main', { id: 'start-main', class: 'start', 'aria-labelledby': 'start-title' }, h('div', { id: 'start-mount' })));
  // Hidden with the attribute too, not only CSS: one main landmark and only the start skip link while it shows.
  const fullOnly = [byId('main'), ...document.querySelectorAll<HTMLElement>('.skip-link:not(#skip-start)')];
  for (const el of fullOnly) el.hidden = true;
  applyStatic();
  const labelSkip = (): void => {
    skip.textContent = sT('skip');
  };
  labelSkip();
  const announcer = createAnnouncer(byId('live-status'), byId('live-alert'));
  createLanguageSwitch(byId('lang-mount'), storage);
  let startTour: Tour | null = null;
  function openFull(source: string, then: 'focus-editor' | 'tour'): void {
    if (then === 'focus-editor') startTour?.close(); // puts the start view back first, as the full tour does
    startTour = null;
    startView?.destroy();
    startView = null;
    document.documentElement.classList.remove('start-mode');
    for (const el of fullOnly) el.hidden = false;
    byId('start-main').remove();
    skip.remove();
    // A recording leaves nothing behind, so the next take starts on the start view again.
    if (!recording) {
      try {
        storage?.setItem(VIEW_KEY, 'full');
      } catch {
        /* private mode: the choice just does not persist */
      }
    }
    freshMounts();
    build(source, sT('carried'), null);
    if (then === 'tour') {
      // v8 requirement 6.2: the tour goes on in the full simulator. Focus is on its button, so it moves into the card.
      byId('tour-button').focus();
      tour?.open();
    } else {
      byId('editor-input').focus();
    }
  }
  startView = mountStartView(byId('start-mount'), {
    source: START_SOURCE,
    room: roomFromSearch(window.location.search), // v10: ?record=1&room=2 or 3 opens that room for recording
    announce: (m) => announcer.status(m),
    openFull: (source) => openFull(source, 'focus-editor'),
  });
  /** v8 requirement 6: the tour starts here. Same button id and dialog as the full simulator's tour. */
  function mountStartTour(): void {
    const mount = byId('tour-mount');
    const button = h('button', { type: 'button', id: 'tour-button', class: 'tour-button', 'aria-controls': 'tour-card', 'aria-expanded': 'false' }, t('tour.button'));
    mount.replaceChildren(button);
    let saved: ReturnType<StartView['snapshot']> | null = null;
    const host: TourHost = {
      begin: () => {
        saved = startView?.snapshot() ?? null;
      },
      restore: () => {
        if (saved !== null) startView?.restore(saved);
        saved = null;
      },
      announce: (m) => announcer.status(m),
      async setup(kind) {
        switch (kind) {
          case 'start-run':
            startView?.run(false);
            break;
          case 'start-room':
            startView?.showRoom(2); // v10: the tour looks at room 2; closing it puts the start view back
            break;
          default:
            break;
        }
      },
    };
    startTour = createTour(button, host, START_TOUR_STEPS, {
      text: (key) => sT(key as StartKey),
      finish: { label: () => sT('tour.continue'), run: () => openFull(START_SOURCE, 'tour') },
    });
  }
  mountStartTour();
  onLangChange(() => {
    if (startView === null) return;
    startTour?.close();
    applyStatic();
    labelSkip();
    const mount = byId('lang-mount');
    mount.replaceWith(mount.cloneNode(false));
    createLanguageSwitch(byId('lang-mount'), storage);
    mountStartTour();
    startView.refresh();
    byId('lang-select').focus();
  });
}
if (showStartView({ search: window.location.search, hash: window.location.hash, stored: storedView(), recording, hasShare: payloadFromHash(window.location.hash) !== null })) {
  enterStart();
} else {
  const start = await initialProgram();
  build(start.source, start.hint, null);
}
// v3 R8: a language change rebuilds the panels in the new language. The program text and the
// forwarding and branch settings stay; a finished run is dropped, so the student presses Run again.
onLangChange(() => {
  const old = app;
  if (old === null || startView !== null) return;
  tour?.close(); // puts the student's own program back before it is read
  const s = old.store.get();
  old.destroy();
  freshMounts();
  build(s.source, null, { challengeActive: s.challengeActive, forwarding: s.forwarding, branchResolution: s.branchResolution, delayed: s.delayed, cacheOn: s.cacheOn, cacheConfig: s.cacheConfig, predictor: s.predictor });
  byId('lang-select').focus();
  app?.announce(t('lang.changed'));
});
