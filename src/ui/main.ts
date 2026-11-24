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
import { byId } from './dom';
import { DEFAULT_EXAMPLE_ID, EXAMPLES, findExample } from '../examples';
import { CHALLENGES } from '../examples/challenges';

applyTokens(document.documentElement);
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
createShareControl(byId('share-mount'), () => app.store.get().source);
createChallengesPanel(byId('challenges-mount'), {
  levels: CHALLENGES,
  storage: browserStorage(),
  getSource: () => app.store.get().source,
  loadLevel: (level) => app.loadSource(level.source, `${level.title} is loaded. ${level.goal}`),
});
