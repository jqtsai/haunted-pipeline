// Guided tour steps (v3 R1). Pure data and index helpers; no DOM.
// Each step highlights one panel (CSS selector) and shows one short caption.
export type TourSetup = 'default-example' | 'run-forwarding-off' | 'show-ghost' | 'forwarding-on' | 'load-use-example' | 'challenge' | 'none'
  // v4 R9.1
  | 'time-travel' | 'predictor' | 'fp-example' | 'cache-level';
export interface TourStep {
  id: string;
  /** CSS selector of the panel to highlight. */
  target: string;
  title: string;
  /** At most MAX_CAPTION characters. */
  caption: string;
  setup: TourSetup;
}
export const MAX_CAPTION = 160;
export const TOUR_STEPS: readonly TourStep[] = [
  { id: 'program', target: '.panel-editor', title: 'Pick or paste a program', setup: 'default-example',
    caption: 'Paste the MIPS you wrote for class, or pick an example from the header. The loop sum example is loaded.' },
  { id: 'run', target: '.panel-controls', title: 'Press Run', setup: 'run-forwarding-off',
    caption: 'Run assembles and runs the program, then draws the pipeline. Forwarding is off here so the hazards show up.' },
  { id: 'ghost', target: '.panel-hazards', title: 'Read a ghost', setup: 'show-ghost',
    caption: 'Each ghost is one hazard. The sentence names the two source lines and the register. Selecting one marks both lines.' },
  { id: 'forwarding', target: '.panel-totals', title: 'Turn forwarding on', setup: 'forwarding-on',
    caption: 'With forwarding on, most ghosts leave and the cycle count drops. The totals show both settings side by side.' },
  { id: 'timetravel', target: '.panel-timetravel', title: 'Travel back in time', setup: 'time-travel',
    caption: 'Step back a cycle or drag the slider. Registers, memory, console and ghosts all show that moment. Left and Right move one cycle.' },
  { id: 'predictor', target: '.panel-predictor', title: 'Try a branch predictor', setup: 'predictor',
    caption: 'A 2-bit predictor guesses the loop branch. Only wrong guesses flush, and they get their own MISPREDICT ghost.' },
  { id: 'fp', target: '.panel-fpregisters', title: 'Floating point', setup: 'fp-example',
    caption: 'l.d, add.d and syscall 3 work as in MARS. The $f registers show hex, float and the even/odd pair as a double.' },
  { id: 'cache', target: '.panel-cache', title: 'Haunted Cache', setup: 'cache-level',
    caption: 'Turn on the data cache: each miss is a ghost with its reason (compulsory, capacity, conflict), plus hit rate and AMAT.' },
  { id: 'coach', target: '.panel-hazards', title: 'Read the coach hint', setup: 'load-use-example',
    caption: 'A load-use ghost stays even with forwarding. The coach suggests an instruction to move so the ghost can be exorcised.' },
  { id: 'challenge', target: '.panel-challenges', title: 'Try a challenge', setup: 'challenge',
    caption: 'Each level is a program with too many ghosts. Edit the code until it hits the cycle target, then press Check.' },
  { id: 'share', target: '#share-mount', title: 'Share your program', setup: 'none',
    caption: 'Share link puts your program in the page address. Anyone who opens it sees the same code. Nothing is uploaded.' },
];
export const nextIndex = (i: number, n: number): number => Math.min(Math.max(0, i) + 1, Math.max(0, n - 1));
export const prevIndex = (i: number): number => Math.max(0, i - 1);
