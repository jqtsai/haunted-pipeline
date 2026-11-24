// Browser entry point.
import './theme.css';
import { applyTokens } from './tokens';
import { createAnnouncer } from './announcer';

applyTokens(document.documentElement);

const announcer = createAnnouncer(
  document.getElementById('live-status')!,
  document.getElementById('live-alert')!,
);
announcer.status('Haunted Pipeline is ready.');
