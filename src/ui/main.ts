// Browser entry point.
import './theme.css';
import { applyTokens } from './tokens';
import { mountApp } from './app';
import { createChallengesPanel } from './challenges';
import { createExamplesPicker } from './examplesPicker';
import { browserStorage } from './progress';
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
const app = mountApp(first.source, hintFor(first.title));
createExamplesPicker(byId('examples-mount'), EXAMPLES, (e) => app.loadSource(e.source, hintFor(e.title)));
createChallengesPanel(byId('challenges-mount'), {
  levels: CHALLENGES,
  storage: browserStorage(),
  getSource: () => app.store.get().source,
  loadLevel: (level) => app.loadSource(level.source, `${level.title} is loaded. ${level.goal}`),
});
