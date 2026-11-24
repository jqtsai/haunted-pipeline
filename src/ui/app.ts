// Application controller: owns the state and wires the panels to the simulator core.
//
// Data flow (design.md §1): source -> assemble() -> Machine -> Trace -> simulatePipeline -> panels.
// Step and Run assemble first when needed, so "paste the program, press Run" works (product.md).
// Editing the source discards the Machine and Trace (R5.7).

import { assemble, type AsmError, type Program } from '../core/assembler';
import { Machine } from '../core/cpu/machine';
import { formatRuntimeError } from '../core/cpu/errors';
import { createAnnouncer, type Announcer } from './announcer';
import { createControls, type Controls, type Tone } from './controls';
import { byId, plural } from './dom';
import { createEditor, type Editor } from './editor';
import { renderErrors } from './errorsList';
import { createInputBox, type InputBox } from './inputBox';
import { createRegistersPanel } from './registersPanel';
import { createMemoryPanel } from './memoryPanel';
import { createConsolePanel } from './consolePanel';
import { SP } from '../core/isa';
import { Runner } from './runner';
import { bindShortcuts } from './shortcuts';
import { createStore, type Store } from './store';

export interface AppState {
  source: string;
  program: Program | null;
  errors: readonly AsmError[];
  machine: Machine | null;
  running: boolean;
  /** Set after an edit discarded a previous program, for the status message. */
  edited: boolean;
  forwarding: boolean;
}

export interface App {
  readonly store: Store<AppState>;
  loadSource(source: string): void;
}

export function mountApp(initialSource: string): App {
  const announcer: Announcer = createAnnouncer(byId('live-status'), byId('live-alert'));
  const store = createStore<AppState>({
    source: initialSource,
    program: null,
    errors: [],
    machine: null,
    running: false,
    edited: false,
    forwarding: true,
  });
  let runner: Runner | null = null;

  // ---------- actions ----------

  function stopRunner(): void {
    runner?.pause();
    runner = null;
  }

  function doAssemble(): Machine | null {
    stopRunner();
    const result = assemble(store.get().source);
    if (!result.ok) {
      store.set({ program: null, machine: null, errors: result.errors, running: false, edited: false });
      const first = result.errors[0]!;
      announcer.error(`${plural(result.errors.length, 'assembly error')}. First: line ${first.line}, column ${first.column}: ${first.message}`);
      return null;
    }
    const machine = new Machine(result.program);
    store.set({ program: result.program, machine, errors: [], running: false, edited: false });
    announcer.status(`Assembled ${plural(result.program.text.length, 'instruction')}. Press Step or Run.`);
    return machine;
  }

  function ensureMachine(): Machine | null {
    return store.get().machine ?? doAssemble();
  }

  function step(): void {
    if (store.get().running) return;
    const m = ensureMachine();
    if (m === null || m.isStopped) return;
    const before = m.status;
    m.step();
    store.set({ machine: m });
    if (m.status !== before || m.isStopped) announceStatus(m);
  }

  function run(): void {
    const s = store.get();
    if (s.running) {
      runner?.pause();
      return;
    }
    const m = ensureMachine();
    if (m === null || m.isStopped) return;
    if (m.status === 'awaiting-input' && m.pendingInput === 0) {
      inputBox.focus();
      return;
    }
    runner = new Runner(m, {
      onChunk: () => renderLight(),
      onDone: (_, reason) => {
        runner = null;
        store.set({ running: false, machine: m });
        if (reason === 'input') inputBox.focus();
        announceStatus(m);
      },
    });
    store.set({ running: true });
    announcer.status('Running.');
    runner.start();
  }

  function reset(): void {
    stopRunner();
    const m = store.get().machine;
    if (m === null) return;
    m.reset();
    store.set({ machine: m, running: false });
    announcer.status('Reset. Press Step or Run.');
  }

  function submitInput(values: number[]): void {
    const m = ensureMachine();
    if (m === null) return;
    const wasWaiting = m.status === 'awaiting-input';
    for (const v of values) m.provideInput(v);
    store.set({ machine: m });
    announcer.status(`${plural(values.length, 'input value')} received.`);
    if (wasWaiting && !store.get().running) run();
  }

  function onEdit(source: string): void {
    const had = store.get().program !== null || store.get().errors.length > 0;
    stopRunner();
    store.set({ source, program: null, machine: null, errors: [], running: false, edited: had || store.get().edited });
  }

  function loadSource(source: string): void {
    stopRunner();
    editor.setValue(source);
    store.set({ source, program: null, machine: null, errors: [], running: false, edited: false });
  }

  // ---------- status ----------

  function statusOf(s: AppState): { text: string; tone: Tone } {
    if (s.errors.length > 0) {
      return { text: `${plural(s.errors.length, 'assembly error')}. Fix them and assemble again.`, tone: 'error' };
    }
    const m = s.machine;
    if (m === null) {
      return s.edited
        ? { text: 'Program changed. Press Assemble, Step or Run to assemble it again.', tone: 'neutral' }
        : { text: 'Press Run to assemble and run the program, or Step to go one instruction at a time.', tone: 'neutral' };
    }
    const n = plural(m.trace.length, 'instruction');
    switch (m.status) {
      case 'ready': return { text: `Assembled ${plural(m.program.text.length, 'instruction')}. Press Step or Run.`, tone: 'neutral' };
      case 'running':
        return s.running
          ? { text: `Running… ${n} so far.`, tone: 'neutral' }
          : { text: `Paused after ${n}. Next: line ${m.currentLine ?? '?'}.`, tone: 'neutral' };
      case 'awaiting-input': return { text: 'Waiting for input: type an integer for syscall 5.', tone: 'wait' };
      case 'exited': return { text: `Program exited after ${n}.`, tone: 'ok' };
      case 'error':
      case 'limit':
        return { text: `${formatRuntimeError(m.error!)} (after ${n}).`, tone: 'error' };
    }
  }

  function announceStatus(m: Machine): void {
    const { text, tone } = statusOf({ ...store.get(), machine: m });
    if (tone === 'error') announcer.error(text);
    else announcer.status(text);
  }

  // ---------- panels ----------

  const editor: Editor = createEditor(byId('editor-mount'), onEdit);
  const errorsMount = byId('errors-mount');
  const controls: Controls = createControls(byId('controls-mount'), { assemble: () => void doAssemble(), step, runOrPause: run, reset });
  const consoleMount = byId('console-mount');
  const inputBox: InputBox = createInputBox(consoleMount, submitInput);
  const consolePanel = createConsolePanel(consoleMount);
  const registersPanel = createRegistersPanel(byId('registers-mount'));
  const memoryPanel = createMemoryPanel(byId('memory-mount'));

  bindShortcuts(document, {
    assemble: () => void doAssemble(),
    step,
    runOrPause: run,
    reset,
    toggleForwarding: () => store.set({ forwarding: !store.get().forwarding }),
  });

  /** Cheap updates, also done between Run chunks. */
  function renderLight(): void {
    const s = store.get();
    const m = s.machine;
    const { text, tone } = statusOf(s);
    controls.render({
      canStep: m === null ? s.errors.length === 0 : !m.isStopped,
      canRun: m === null ? s.errors.length === 0 : !m.isStopped,
      running: s.running,
      canReset: m !== null,
      status: text,
      tone,
    });
    inputBox.render({ awaiting: m?.status === 'awaiting-input', pending: m?.pendingInput ?? 0 });
    editor.setCurrentLine(m === null ? null : m.isStopped ? (m.error?.line ?? null) : m.currentLine);
    const snap = m?.snapshot() ?? null;
    registersPanel.render({ regs: snap?.regs ?? null, pc: snap?.pc ?? null, changed: snap?.changedRegs ?? new Set() });
    memoryPanel.render({
      readByte: m === null ? null : (a) => m.memory.readByte(a),
      changedBytes: snap?.changedBytes ?? new Set(),
      sp: snap === null ? null : snap.regs[SP]! >>> 0,
    });
    consolePanel.render(m?.consoleChunks ?? null);
  }

  function render(): void {
    const s = store.get();
    renderErrors(errorsMount, s.errors, (e) => editor.revealLine(e.line, e.column));
    editor.setErrorLines(s.errors.map((e) => e.line));
    renderLight();
  }

  store.subscribe(render);
  editor.setValue(initialSource);
  render();

  return { store, loadSource };
}
