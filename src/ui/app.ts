// Application controller: owns the state and wires the panels to the simulator core.
//
// Data flow (design.md §1): source -> assemble() -> Machine -> Trace -> simulatePipeline -> panels.
// Step and Run assemble first when needed, so "paste the program, press Run" works (product.md).
// Editing the source discards the Machine and Trace (R5.7).

import { assemble, type AsmError, type Program } from '../core/assembler';
import { Machine } from '../core/cpu/machine';
import { messageText, runtimeErrorText } from './errorText';
import { friendlyOf } from './friendly';
import { createAnnouncer, type Announcer } from './announcer';
import { createControls, type Controls, type Tone } from './controls';
import { byId } from './dom';
import { t, tn } from './i18n';
import { createEditor, type Editor } from './editor';
import { renderErrors } from './errorsList';
import { createInputBox, type InputBox } from './inputBox';
import { createRegistersPanel } from './registersPanel';
import { createMemoryPanel } from './memoryPanel';
import { createConsolePanel } from './consolePanel';
import { createFpRegistersPanel } from './fpRegistersPanel';
import { SP } from '../core/isa';
import { simulatePipeline, suggestExorcism, type Hazard, type PipelineConfig, type PipelineResult } from '../core/pipeline';
type BranchResolution = PipelineConfig['branchResolution'];
import type { HazardGroup } from './hazardGroups';
import { ghostText } from './ghostText';
import { createTimeline } from './timeline';
import { createHazardList } from './hazardList';
import { pageCountOf, pageOfRow, pageWindow } from './timelinePage';
import { downloadSvg, svgFileName, timelineSvg } from './timelineSvg';
import { createBranchSelect, createDelayedSwitch, createForwardingSwitch, createTotals } from './totals';
import { readsText } from '../core/cpu/syscalls';
import { Runner } from './runner';
import { TimeTravel } from '../core/timetravel';
import { ghostsAt, retiredBy, stagesAt } from '../core/pipeline/moment';
import { createTimeTravel } from './timeTravel';
import { DEFAULT_CACHE, cacheAt, simulateCache, type CacheConfig, type CacheResult } from '../core/cache';
import { createCachePanel } from './cachePanel';
import { NO_PREDICTOR, type PredictorConfig } from '../core/pipeline';
import { createPredictorControls, createPredictorPanel } from './predictorPanel';
import { CACHE_CHALLENGES } from '../examples/cacheChallenges';
import { bindShortcuts } from './shortcuts';
import { createStore, type Store } from './store';
import { bindDisclosure, type DisclosureBinding } from './disclosure';
import { usesFloatingPoint } from './usesFp';
import { cardText, createResultCard, summarizeGhosts, type CardView } from './resultCard';

export interface AppState {
  source: string;
  program: Program | null;
  errors: readonly AsmError[];
  machine: Machine | null;
  running: boolean;
  /** Set after an edit discarded a previous program, for the status message. */
  edited: boolean;
  forwarding: boolean;
  /** Where conditional branches are decided (v2 R6); jumps are always decided in ID. Not remembered across page loads. */
  branchResolution: BranchResolution;
  /** Timeline page (200 rows each). */
  page: number;
  /** Index into the current setting's hazard list. */
  selected: number | null;
  /** Shown before the first assembly, e.g. which example is loaded (R12.7). */
  hint: string | null;
  /** v4 R1: the cycle being viewed, or null to follow the live machine. */
  cycle: number | null;
  /** v4 R3.5: delayed branching, off by default as in MARS. */
  delayed: boolean;
  /** v4 R4: the data cache model, off by default. */
  cacheOn: boolean;
  cacheConfig: CacheConfig;
  /** v4 R5: branch predictor, none by default. */
  predictor: PredictorConfig;
  /** v6 R2.3: an exorcism challenge level is loaded; the challenges section opens by itself. */
  challengeActive: boolean;
}

export interface App {
  readonly store: Store<AppState>;
  /** Stops a running program and removes the document-level shortcut listener (used when the language changes). */
  destroy(): void;
  loadSource(source: string, hint?: string, challenge?: boolean): void;
  /** Runs the loaded program (assembling first) and resolves when the run has stopped. Used by the tour. */
  runToEnd(): Promise<void>;
  setForwarding(on: boolean): void;
  /** Selects the first ghost of the current setting, if any. Returns whether there was one. */
  selectFirstGhost(): boolean;
  announce(message: string): void;
  announceError(message: string): void;
}

export function mountApp(initialSource: string, initialHint: string | null = null): App {
  const announcer: Announcer = createAnnouncer(byId('live-status'), byId('live-alert'));
  const store = createStore<AppState>({
    source: initialSource,
    program: null,
    errors: [],
    machine: null,
    running: false,
    edited: false,
    forwarding: true,
    branchResolution: 'ID',
    page: 0,
    selected: null,
    hint: initialHint,
    cycle: null,
    delayed: false,
    cacheOn: false,
    cacheConfig: DEFAULT_CACHE,
    predictor: { ...NO_PREDICTOR, entries: 16 },
    challengeActive: false,
  });
  let runner: Runner | null = null;
  let lastSummary: string | null = null;

  // simulatePipeline is pure, so results are cached per machine and trace length.
  let cache: { machine: Machine; length: number; branch: BranchResolution; delayed: boolean; predictorKey: string; on: PipelineResult; off: PipelineResult; coach: Map<string, string | null> } | null = null;
  function pipelines(m: Machine | null, branch: BranchResolution, predictor: PredictorConfig = store.get().predictor): NonNullable<typeof cache> | null {
    if (m === null) return null;
    const delayed = m.delayedBranching;
    const predictorKey = `${predictor.kind}|${predictor.entries}`;
    if (cache === null || cache.machine !== m || cache.length !== m.trace.length || cache.branch !== branch || cache.delayed !== delayed || cache.predictorKey !== predictorKey) {
      cache = {
        machine: m,
        length: m.trace.length,
        branch,
        delayed,
        predictorKey,
        on: simulatePipeline(m.trace, { forwarding: true, branchResolution: branch, delayed, predictor }),
        off: simulatePipeline(m.trace, { forwarding: false, branchResolution: branch, delayed, predictor }),
        coach: new Map(),
      };
    }
    return cache;
  }
  const lastPage = (m: Machine): number => Math.max(0, pageCountOf(m.trace.length) - 1);
  const fresh = { page: 0, selected: null, cycle: null } as const;
  // v4 R1: one TimeTravel per machine and trace length (more input can extend a paused run).
  let travel: { machine: Machine; length: number; tt: TimeTravel } | null = null;
  function timeTravelFor(m: Machine): TimeTravel {
    if (travel === null || travel.machine !== m || travel.length !== m.trace.length) {
      travel = { machine: m, length: m.trace.length, tt: new TimeTravel(m) };
    }
    return travel.tt;
  }
  // v4 R4.7: the cache is simulated only while it is on, once per machine, trace length and setting.
  let cacheMemo: { machine: Machine; length: number; key: string; result: CacheResult } | null = null;
  function cacheResult(s: AppState): CacheResult | null {
    const m = s.machine;
    if (!s.cacheOn || m === null || s.running) return null;
    const key = JSON.stringify(s.cacheConfig);
    if (cacheMemo === null || cacheMemo.machine !== m || cacheMemo.length !== m.trace.length || cacheMemo.key !== key) {
      cacheMemo = { machine: m, length: m.trace.length, key, result: simulateCache(m.trace, s.cacheConfig) };
    }
    return cacheMemo.result;
  }
  /** The viewed cycle clamped to the current run, or null when following the live machine. */
  function viewedCycle(s: AppState): number | null {
    if (s.cycle === null || s.running) return null;
    const r = currentResult(s);
    if (r === null || r.rows.length === 0) return null;
    return Math.min(s.cycle, r.totalCycles);
  }
  /** The machine whose state the panels show: the live one, or a replay at the viewed cycle (R1.2). */
  function viewMachine(s: AppState): Machine | null {
    const m = s.machine;
    const c = viewedCycle(s);
    if (m === null || c === null) return m;
    return timeTravelFor(m).seek(retiredBy(currentResult(s)!, c));
  }
  function goCycle(cycle: number): void {
    const s = store.get();
    const r = currentResult(s);
    if (s.running || r === null || r.rows.length === 0) return;
    const c = Math.min(Math.max(0, cycle), r.totalCycles);
    const retired = retiredBy(r, c);
    store.set({ cycle: c, page: pageOfRow(Math.min(retired, r.rows.length - 1)) });
    announcer.status(t('tt.announce', { n: c, total: r.totalCycles, retired }));
  }

  // ---------- actions ----------

  function stopRunner(): void {
    runner?.pause();
    runner = null;
  }

  function doAssemble(): Machine | null {
    stopRunner();
    const result = assemble(store.get().source, { delayedBranching: store.get().delayed });
    if (!result.ok) {
      store.set({ program: null, machine: null, errors: result.errors, running: false, edited: false, ...fresh });
      const first = result.errors[0]!;
      {
        const fr = friendlyOf(first, { line: first.line, column: first.column });
        announcer.error(`${t('status.asmFirst', { count: tn('unit.asmError', result.errors.length), line: first.line, column: first.column, message: messageText(first) })} ${fr.ghost} ${fr.next}`);
      }
      return null;
    }
    const machine = new Machine(result.program, { delayedBranching: store.get().delayed });
    store.set({ program: result.program, machine, errors: [], running: false, edited: false, ...fresh });
    announcer.status(t('status.assembled', { count: tn('unit.instruction', result.program.text.length) }));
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
    store.set({ machine: m, page: lastPage(m), cycle: null });
    if (m.status !== before || m.isStopped) announceStatus(m);
  }

  function run(quiet = false): void {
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
        store.set({ running: false, machine: m, page: lastPage(m) });
        if (reason === 'input') inputBox.focus();
        announceStatus(m);
        if (!quiet) revealResult();
      },
    });
    store.set({ running: true, cycle: null });
    announcer.status(t('status.running'));
    runner.start();
  }

  function reset(): void {
    stopRunner();
    const m = store.get().machine;
    if (m === null) return;
    m.reset();
    store.set({ machine: m, running: false, ...fresh });
    announcer.status(t('status.reset'));
  }

  function submitInput(values: string[]): void {
    const m = ensureMachine();
    if (m === null) return;
    const wasWaiting = m.status === 'awaiting-input';
    for (const v of values) m.provideInput(v);
    store.set({ machine: m });
    announcer.status(t('status.inputReceived', { values: tn('unit.inputValue', values.length) }));
    if (wasWaiting && !store.get().running) run();
  }

  function onEdit(source: string): void {
    const had = store.get().program !== null || store.get().errors.length > 0;
    stopRunner();
    store.set({ source, program: null, machine: null, errors: [], running: false, edited: had || store.get().edited, hint: null, ...fresh });
  }

  function loadSource(source: string, hint?: string, challenge = false): void {
    stopRunner();
    editor.setValue(source);
    store.set({ challengeActive: challenge, source, program: null, machine: null, errors: [], running: false, edited: false, hint: hint ?? null, ...fresh });
    if (hint !== undefined) announcer.status(hint);
  }

  function selectHazard(index: number): void {
    const hz = currentHazards()[index];
    if (hz === undefined) return;
    store.set({ selected: store.get().selected === index ? null : index, page: pageOfRow(hz.consumerSeq) });
  }

  function exportSvg(): void {
    const s = store.get();
    const result = currentResult(s);
    if (result === null || s.machine === null || result.rows.length === 0) return;
    const window = pageWindow(result, s.page);
    downloadSvg(svgFileName(window.page), timelineSvg({ program: s.program, trace: s.machine.trace, result, window }));
    announcer.status(t('status.exported', { from: window.firstRow + 1, to: window.lastRow + 1, file: svgFileName(window.page) }));
  }
  function setPage(page: number): void {
    store.set({ page: Math.max(0, page) });
  }

  function toggleForwarding(): void {
    // Hazard indices differ between the two settings, so the selection is cleared.
    store.set({ forwarding: !store.get().forwarding, selected: null });
    const on = store.get().forwarding;
    // R10.2: recomputed from the existing trace; the program is not run again.
    announcer.status(t('status.forwarding', { state: t(on ? 'state.on' : 'state.off'), summary: lastSummary ?? '' }).trim());
  }

  function setBranchResolution(value: BranchResolution): void {
    store.set({ branchResolution: value, selected: null });
    announcer.status(t('status.branch', { where: value, summary: lastSummary ?? '' }).trim());
  }
  function setDelayed(on: boolean): void {
    stopRunner();
    // The setting changes what the program computes, so the run is discarded and Run starts over.
    store.set({ delayed: on, machine: null, running: false, ...fresh });
    announcer.status(t('status.delayed', { state: t(on ? 'state.on' : 'state.off') }));
  }
  function currentResult(s: AppState = store.get()): PipelineResult | null {
    const p = pipelines(s.machine, s.branchResolution, s.predictor);
    return p === null ? null : s.forwarding ? p.on : p.off;
  }

  function currentHazards(): readonly Hazard[] {
    return currentResult()?.hazards ?? [];
  }

  // ---------- status ----------

  function statusOf(s: AppState): { text: string; tone: Tone } {
    if (s.errors.length > 0) {
      return { text: t('status.asmErrors', { count: tn('unit.asmError', s.errors.length) }), tone: 'error' };
    }
    const m = s.machine;
    if (m === null) {
      return s.edited
        ? { text: t('status.edited'), tone: 'neutral' }
        : { text: s.hint ?? t('status.pressRun'), tone: 'neutral' };
    }
    const n = tn('unit.instruction', m.trace.length);
    switch (m.status) {
      case 'ready': return { text: t('status.assembled', { count: tn('unit.instruction', m.program.text.length) }), tone: 'neutral' };
      case 'running':
        return s.running
          ? { text: t('status.runningSoFar', { n }), tone: 'neutral' }
          : { text: t('status.paused', { n, line: m.currentLine ?? '?' }), tone: 'neutral' };
      case 'awaiting-input': return { text: t('status.awaiting'), tone: 'wait' };
      case 'exited': return { text: t('status.exited', { n }), tone: 'ok' };
      case 'error':
      case 'limit':
      {
        const fr = friendlyOf(m.error!, { line: m.error!.line });
        return { text: `${t('status.runtimeError', { error: runtimeErrorText(m.error!), n })} ${fr.ghost} ${fr.next}`, tone: 'error' };
      }
    }
  }

  function announceStatus(m: Machine): void {
    const s = { ...store.get(), machine: m };
    const { text, tone } = statusOf(s);
    if (tone === 'error') announcer.error(text);
    // v6 R1.6: the result card's sentence goes through the same live region, not a second one.
    else announcer.status(m.status === 'exited' ? `${text} ${cardText(cardViewOf(s, currentResult(s)))}` : text);
  }

  /** v6 R1.4: what the result card shows for the current state. */
  function cardViewOf(s: AppState, result: PipelineResult | null): CardView {
    if (s.running) return { kind: 'running' };
    if (s.errors.length > 0) return { kind: 'asm-error', line: s.errors[0]!.line };
    const m = s.machine;
    if (m === null) return { kind: 'before' };
    switch (m.status) {
      case 'ready': return { kind: 'before' };
      case 'running': return { kind: 'paused' };
      case 'awaiting-input': return { kind: 'waiting' };
      case 'error':
      case 'limit': return { kind: 'run-error' };
      case 'exited': return { kind: 'done', counts: summarizeGhosts(result?.hazards ?? []), forwarding: s.forwarding };
    }
  }

  const reducedMotion = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /**
   * v6 R1.3: after a run the user started, scroll just enough to show the result card and the first
   * ghost of the timeline. The card is never scrolled out of view, so the Run button stays close.
   */
  function revealResult(): void {
    const card = controls.dock.getBoundingClientRect();
    const vh = window.innerHeight;
    let dy = 0;
    if (card.bottom > vh) dy = card.bottom - vh + 8;
    else if (card.top < 0) dy = card.top - 8;
    // Keep the first three ghosts on the 1280 x 720 teaching frame when space allows. The third
    // target makes the first stall/flush pair and the next ghost visible; the cap below keeps the
    // result strip in view. Fall back to the third instruction row when there are no ghosts.
    const rows = document.querySelectorAll('table.timeline tbody tr');
    const ghosts = document.querySelectorAll('table.timeline button.ghost-button');
    const target = ghosts[Math.min(2, ghosts.length - 1)] ?? rows[Math.min(2, rows.length - 1)];
    if (target !== null && target !== undefined) {
      const over = target.getBoundingClientRect().bottom - vh;
      if (over > 0) {
        const parent = controls.dock.parentElement?.getBoundingClientRect();
        const stickyRoom = getComputedStyle(controls.dock).position === 'sticky' && parent !== undefined
          ? Math.max(0, parent.bottom - card.bottom)
          : 0;
        dy = Math.max(dy, Math.min(over + 8, card.top - 8 + stickyRoom));
      }
    }
    // Recording mode scrolls inside the body (theme.css), everything else scrolls the window.
    const inBody = document.documentElement.classList.contains('record');
    // v7 design 3: in recording mode land on a clean edge, the top of the result card, so the button
    // row above it is out of view instead of half cut.
    if (inBody) dy = Math.max(dy, card.top - 4);
    if (dy === 0) return;
    (inBody ? document.body : window).scrollBy({ top: dy, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }
  /** "See why": the ghost list heading takes focus (it has tabindex -1) and scrolls into view. */
  function seeWhy(): void {
    byId('h-hazards').focus();
  }

  // ---------- panels ----------

  const editor: Editor = createEditor(byId('editor-mount'), onEdit);
  const errorsMount = byId('errors-mount');
  const controls: Controls = createControls(byId('controls-mount'), { assemble: () => void doAssemble(), step, runOrPause: () => run(), reset });
  const consoleMount = byId('console-mount');
  const inputBox: InputBox = createInputBox(consoleMount, submitInput);
  const consolePanel = createConsolePanel(consoleMount);
  const registersPanel = createRegistersPanel(byId('registers-mount'));
  const memoryPanel = createMemoryPanel(byId('memory-mount'));
  const fpRegistersPanel = createFpRegistersPanel(byId('fpregisters-mount'));
  const timeline = createTimeline(byId('timeline-mount'), { setPage, selectHazard, exportSvg });
  const hazardList = createHazardList(byId('hazards-mount'), selectHazard);
  const forwardingSwitch = createForwardingSwitch(controls.extra, toggleForwarding);
  const resultCard = createResultCard(controls.card, seeWhy);
  const branchSelect = createBranchSelect(controls.advanced, setBranchResolution);
  const delayedSwitch = createDelayedSwitch(controls.advanced, setDelayed);
  const predictorControls = createPredictorControls(controls.advanced, (c) => {
    // Recomputed from the existing trace, like forwarding; the program is not run again.
    store.set({ predictor: c, selected: null });
    announcer.status(t('status.predictor', { predictor: t(`pred.${c.kind}`), entries: c.entries, summary: lastSummary ?? '' }).trim());
  });
  const predictorPanel = createPredictorPanel(byId('predictor-mount'));
  const totals = createTotals(byId('totals-mount'));
  const cachePanel = createCachePanel(byId('cache-mount'), CACHE_CHALLENGES, {
    setEnabled: (on) => {
      store.set({ cacheOn: on });
      announcer.status(t('status.cache', { state: t(on ? 'state.on' : 'state.off') }));
    },
    setConfig: (c) => store.set({ cacheConfig: c }),
    loadLevel: (level) => {
      loadSource(level.source, t('hint.level', { title: t(`cc.${level.id}.title`), goal: t(`cc.${level.id}.goal`) }));
      store.set({ cacheOn: true, cacheConfig: level.cache });
    },
    getSource: () => store.get().source,
    announce: (m) => announcer.status(m),
  });
  const timeTravelPanel = createTimeTravel(byId('timetravel-mount'), {
    go: goCycle,
    live: () => {
      store.set({ cycle: null });
      announcer.status(t('tt.positionLive', ttNumbers()));
    },
  });
  function ttNumbers(): { n: number; total: number; retired: number; instructions: number } {
    const s = store.get();
    const r = currentResult(s);
    const total = r?.totalCycles ?? 0;
    const n = viewedCycle(s) ?? total;
    return { n, total, retired: r === null ? 0 : retiredBy(r, n), instructions: r?.instructions ?? 0 };
  }

  const unbindShortcuts = bindShortcuts(document, {
    assemble: () => void doAssemble(),
    step,
    runOrPause: () => run(),
    reset,
    toggleForwarding,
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
    inputBox.render({ awaiting: m?.status === 'awaiting-input', pending: m?.pendingInput ?? 0, textMode: m?.waitingService != null && readsText(m.waitingService) });
    const v = viewMachine(s);
    editor.setCurrentLine(v === null ? null : v.isStopped ? (v.error?.line ?? null) : v.currentLine);
    const snap = v?.snapshot() ?? null;
    registersPanel.render({ regs: snap?.regs ?? null, pc: snap?.pc ?? null, changed: snap?.changedRegs ?? new Set() });
    fpRegistersPanel.render({ fp: snap?.fp ?? null, flags: snap?.fpFlags ?? 0, changed: snap?.changedFp ?? new Set() });
    memoryPanel.render({
      readByte: v === null ? null : (a) => v.memory.readByte(a),
      changedBytes: snap?.changedBytes ?? new Set(),
      sp: snap === null ? null : snap.regs[SP]! >>> 0,
    });
    consolePanel.render(v?.consoleChunks ?? null);
  }

  function render(): void {
    const s = store.get();
    renderDisclosures(s);
    renderErrors(errorsMount, s.errors, (e) => editor.revealLine(e.line, e.column));
    editor.setErrorLines(s.errors.map((e) => e.line));
    renderLight();
    forwardingSwitch.render(s.forwarding);
    branchSelect.render(s.branchResolution);
    delayedSwitch.render(s.delayed);
    predictorControls.render(s.predictor);
    if (s.running) { // the timeline is drawn when Run stops
      resultCard.render({ kind: 'running' });
      return;
    }

    const both = pipelines(s.machine, s.branchResolution, s.predictor);
    lastSummary = totals.render({ on: both?.on ?? null, off: both?.off ?? null, forwarding: s.forwarding, finished: s.machine?.isStopped ?? false });

    const result = currentResult(s);
    resultCard.render(cardViewOf(s, result));
    const sentence = (hz: Hazard) => ghostText(hz, { forwarding: s.forwarding });
    const selected = s.selected !== null && result !== null && s.selected < result.hazards.length ? s.selected : null;
    const cycle = viewedCycle(s);
    const win = timeline.render({ program: s.program, trace: s.machine?.trace ?? [], result, page: s.page, selected, sentence, settings: `${s.forwarding}|${s.branchResolution}`, cycle });
    const trace = s.machine?.trace ?? [];
    timeTravelPanel.render({
      total: result === null || result.rows.length === 0 ? 0 : result.totalCycles,
      cycle,
      retired: result === null ? 0 : retiredBy(result, cycle ?? result.totalCycles),
      instructions: result?.instructions ?? 0,
      stages: result === null || result.rows.length === 0 ? null : stagesAt(result, cycle ?? result.totalCycles),
      lineOf: (seq) => trace[seq]?.line ?? 0,
    });
    const visible = result === null || cycle === null ? null : new Set(ghostsAt(result, cycle));
    const retiredNow = result === null ? 0 : retiredBy(result, cycle ?? result.totalCycles);
    predictorPanel.render({
      config: s.predictor,
      predictions: result === null || result.rows.length === 0 ? null : result.predictions,
      upTo: result === null ? 0 : cycle === null ? result.predictions.length : result.predictions.filter((p) => p.seq < retiredNow).length,
      cycle,
    });
    const cr = cacheResult(s);
    cachePanel.render({
      enabled: s.cacheOn,
      config: s.cacheConfig,
      result: cr,
      at: cr === null || cycle === null || result === null ? null : cacheAt(cr, retiredBy(result, cycle)),
      cycle,
    });
    // v2 R5: exorcism hint for a load-use group (forwarding on only). Never edits the program.
    const hint = (g: HazardGroup): string | null => {
      if (!s.forwarding || g.first.kind !== 'load-use' || s.program === null || s.machine === null || result === null || both === null) return null;
      if (!both.coach.has(g.key)) {
        const found = suggestExorcism(s.program, s.machine.trace, g.indices.map((i) => result.hazards[i]!), result.config);
        both.coach.set(g.key, found === null ? null : t('coach.move', { move: found.moveLine, text: found.moveText, after: found.afterLine, before: found.beforeLine }));
      }
      return both.coach.get(g.key)!;
    };
    hazardList.render({ result, window: win, selected, forwarding: s.forwarding, sentence, hint, visible });
    const hz = selected === null ? null : result!.hazards[selected]!;
    editor.setHighlights(hz === null ? [] : [hz.producerLine, hz.consumerLine]);
  }

  // v6 R2: closed by default; each opens by itself only when it matters, and never against the user's own choice.
  const disclosures: Record<'fp' | 'predictor' | 'cache' | 'challenges' | 'advanced', DisclosureBinding> = {
    fp: bindDisclosure(byId<HTMLDetailsElement>('d-fpregisters')),
    predictor: bindDisclosure(byId<HTMLDetailsElement>('d-predictor')),
    cache: bindDisclosure(byId<HTMLDetailsElement>('d-cache')),
    challenges: bindDisclosure(byId<HTMLDetailsElement>('d-challenges')),
    advanced: bindDisclosure(controls.advancedDetails),
  };
  const memoryDisclosure = bindDisclosure(byId<HTMLDetailsElement>('d-memory'));
  function renderDisclosures(s: AppState): void {
    const predictorOn = s.predictor.kind !== 'none';
    disclosures.fp.update(usesFloatingPoint(s.program));
    disclosures.predictor.update(predictorOn);
    disclosures.cache.update(s.cacheOn);
    disclosures.challenges.update(s.challengeActive);
    disclosures.advanced.update(s.branchResolution !== 'ID' || s.delayed || predictorOn);
    memoryDisclosure.update(false);
  }
  store.subscribe(render);
  editor.setValue(initialSource);
  render();

  function runToEnd(): Promise<void> {
    return new Promise((resolve) => {
      const s = store.get();
      if (s.machine?.isStopped === true) store.set({ machine: null }); // run again from the start
      run(true); // the tour moves the page itself
      if (!store.get().running) return resolve();
      const off = store.subscribe((st) => {
        if (!st.running) {
          off();
          resolve();
        }
      });
    });
  }
  function setForwarding(on: boolean): void {
    if (store.get().forwarding !== on) toggleForwarding();
  }
  function selectFirstGhost(): boolean {
    if (currentHazards().length === 0) return false;
    store.set({ selected: 0, page: pageOfRow(currentHazards()[0]!.consumerSeq) });
    return true;
  }
  return { store, destroy: () => { stopRunner(); unbindShortcuts(); memoryDisclosure.unbind(); for (const d of Object.values(disclosures)) d.unbind(); }, loadSource, runToEnd, setForwarding, selectFirstGhost, announce: (m) => announcer.status(m), announceError: (m) => announcer.error(m) };
}
