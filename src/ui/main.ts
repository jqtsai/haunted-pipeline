// Browser entry point.
import './theme.css';
import { applyTokens } from './tokens';
import { mountApp } from './app';
import { createChallengesPanel } from './challenges';
import { createExamplesPicker } from './examplesPicker';
import { browserStorage } from './progress';
import { decodeShare, payloadFromHash } from './share';
import { createShareControl } from './shareButton';
import { ghostSprite } from './ghosts';
import { byId, h } from './dom';
import { DEFAULT_EXAMPLE_ID, EXAMPLES, findExample } from '../examples';
import { CHALLENGES } from '../examples/challenges';
import { registerServiceWorker } from './pwa';
import { createFileControls } from './fileButtons';
import { createTour, type TourHost } from './tour/tour';

applyTokens(document.documentElement);
registerServiceWorker();
byId('brand-ghost').append(ghostSprite('decorative'));

const hintFor = (title: string): string =>
  `The "${title}" example is loaded. Press Run (F5 or Alt+R) to run it and see the ghosts, or paste your own program.`;

// R12.7: first visit starts with the loop sum example and a hint.
const first = findExample(DEFAULT_EXAMPLE_ID)!;

/** v2 R8: a share link in the URL hash replaces the default example. A bad link falls back to it. */
async function initialProgram(): Promise<{ source: string; hint: string }> {
  const fallback = { source: first.source, hint: hintFor(first.title) };
  const payload = payloadFromHash(window.location.hash);
  if (payload === null) return fallback;
  try {
    return { source: await decodeShare(payload), hint: 'Loaded the program from the share link. Press Run (F5 or Alt+R) to run it.' };
  } catch (e) {
    const why = e instanceof Error ? e.message : 'It could not be read.';
    return { source: first.source, hint: `The share link could not be opened. ${why} Showing the default example.` };
  }
}

const start = await initialProgram();
const app = mountApp(start.source, start.hint);
createExamplesPicker(byId('examples-mount'), EXAMPLES, (e) => app.loadSource(e.source, hintFor(e.title)));
createFileControls(byId('files-mount'), byId('editor-mount'), {
  getSource: () => app.store.get().source,
  load: (text, name) => app.loadSource(text, `Opened ${name}. Press Run (F5 or Alt+R) to run it.`),
  announce: (m) => app.announce(m),
  announceError: (m) => app.announceError(m),
});
createShareControl(byId('share-mount'), () => app.store.get().source);
createChallengesPanel(byId('challenges-mount'), {
  levels: CHALLENGES,
  storage: browserStorage(),
  getSource: () => app.store.get().source,
  loadLevel: (level) => app.loadSource(level.source, `${level.title} is loaded. ${level.goal}`),
});

// v3 R1: guided tour. The host puts the user's program and forwarding setting back when it ends.
const tourButton = h('button', { type: 'button', id: 'tour-button', class: 'tour-button', 'aria-controls': 'tour-card', 'aria-expanded': 'false' }, 'Take the tour');
byId('tour-mount').append(tourButton);
let saved: { source: string; forwarding: boolean } | null = null;
const tourHost: TourHost = {
  begin: () => {
    const s = app.store.get();
    saved = { source: s.source, forwarding: s.forwarding };
  },
  restore: () => {
    if (saved === null) return;
    app.setForwarding(saved.forwarding);
    if (app.store.get().source !== saved.source) app.loadSource(saved.source);
    saved = null;
  },
  announce: (m) => app.announce(m),
  async setup(kind) {
    const example = (id: string): void => {
      const e = findExample(id);
      if (e !== undefined && app.store.get().source !== e.source) app.loadSource(e.source, hintFor(e.title));
    };
    switch (kind) {
      case 'default-example':
        example(DEFAULT_EXAMPLE_ID);
        break;
      case 'run-forwarding-off':
        example(DEFAULT_EXAMPLE_ID);
        app.setForwarding(false);
        await app.runToEnd();
        break;
      case 'show-ghost':
        app.selectFirstGhost();
        break;
      case 'forwarding-on':
        app.setForwarding(true);
        break;
      case 'load-use-example':
        example('load-use');
        app.setForwarding(true);
        await app.runToEnd();
        break;
      case 'challenge':
        document.querySelector<HTMLButtonElement>('#challenges-mount .challenge-list button')?.click();
        break;
      case 'none':
        break;
    }
  },
};
createTour(tourButton, tourHost);
