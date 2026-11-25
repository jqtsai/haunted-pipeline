// Shared by the CLI and the MCP server (v3 R3, R4): assemble, run, and summarise a program.
// Pure and DOM-free; it reuses src/core and the pure UI modules (grouping, ghost sentences).
// Pipeline rules come from mips-subset.md through simulatePipeline; nothing is re-implemented here.
import { assemble, type AsmError } from '../core/assembler';
import { Machine, DEFAULT_STEP_LIMIT } from '../core/cpu/machine';
import { formatRuntimeError } from '../core/cpu/errors';
import { registerName } from '../core/isa';
import { NO_PREDICTOR, simulatePipeline, type HazardKind, type PipelineConfig, type PredictorConfig } from '../core/pipeline';
import { groupHazards } from '../ui/hazardGroups';
import { ghostText, KIND_BADGE } from '../ui/ghostText';
export type BranchResolution = PipelineConfig['branchResolution'];
export interface AnalyseOptions {
  /** Input lines for syscalls 5, 6 and 7 (numbers are turned into their text). */
  input?: readonly (number | string)[];
  /** Default true. */
  forwarding?: boolean;
  /** Default 'ID'. */
  branch?: BranchResolution;
  /** v4: delayed branching (default false, as in MARS). */
  delayed?: boolean;
  /** v4: branch predictor (default none). */
  predictor?: PredictorConfig;
  stepLimit?: number;
}
export type Outcome = 'exited' | 'error' | 'limit' | 'input' | 'assembly-error';
export interface GroupReport {
  kind: HazardKind;
  badge: string;
  producerLine: number;
  consumerLine: number;
  register: string | null;
  count: number;
  cyclesLost: number;
  wouldForwardingFix: boolean;
  sentence: string;
}
export interface Totals {
  instructions: number;
  /** Cycles with the chosen settings. */
  cycles: number;
  forwardingOn: number;
  forwardingOff: number;
  stallCycles: number;
  flushCycles: number;
}
export interface Report {
  ok: boolean;
  outcome: Outcome;
  settings: { forwarding: boolean; branch: BranchResolution; delayed: boolean; predictor: PredictorConfig };
  /** $a0 of syscall 17, or null. */
  exitCode: number | null;
  errors: AsmError[];
  runtimeError: { line: number; message: string } | null;
  console: string;
  totals: Totals | null;
  ghosts: { total: number; groups: GroupReport[] };
}
/** 0 only for a normal exit (R3.3). */
export function exitCode(r: Report): 0 | 1 {
  return r.outcome === 'exited' ? 0 : 1;
}
const EMPTY_GHOSTS = { total: 0, groups: [] };
export function assembleOnly(source: string): { ok: true; instructions: number; dataBytes: number; labels: Record<string, number> } | { ok: false; errors: AsmError[] } {
  const a = assemble(source);
  if (!a.ok) return { ok: false, errors: a.errors };
  return { ok: true, instructions: a.program.text.length, dataBytes: a.program.data.bytes.length, labels: Object.fromEntries(a.program.labels) };
}
export function analyse(source: string, opts: AnalyseOptions = {}): Report {
  const forwarding = opts.forwarding ?? true;
  const branch = opts.branch ?? 'ID';
  const delayed = opts.delayed ?? false;
  const predictor = opts.predictor ?? NO_PREDICTOR;
  const settings = { forwarding, branch, delayed, predictor };
  const a = assemble(source, { delayedBranching: delayed });
  if (!a.ok) {
    return { ok: false, outcome: 'assembly-error', settings, exitCode: null, errors: a.errors, runtimeError: null, console: '', totals: null, ghosts: EMPTY_GHOSTS };
  }
  const m = new Machine(a.program, { input: [...(opts.input ?? [])], stepLimit: opts.stepLimit ?? DEFAULT_STEP_LIMIT, delayedBranching: delayed });
  m.run();
  const on = simulatePipeline(m.trace, { forwarding: true, branchResolution: branch, delayed, predictor });
  const off = simulatePipeline(m.trace, { forwarding: false, branchResolution: branch, delayed, predictor });
  const chosen = forwarding ? on : off;
  const groups: GroupReport[] = groupHazards(chosen.hazards).map((g) => ({
    kind: g.first.kind,
    badge: KIND_BADGE[g.first.kind],
    producerLine: g.first.producerLine,
    consumerLine: g.first.consumerLine,
    register: g.first.register === null ? null : registerName(g.first.register),
    count: g.indices.length,
    cyclesLost: g.first.cyclesLost,
    wouldForwardingFix: g.first.wouldForwardingFix,
    sentence: ghostText(g.first, { forwarding }),
  }));
  const outcome: Outcome = m.status === 'exited' ? 'exited' : m.status === 'awaiting-input' ? 'input' : m.status === 'limit' ? 'limit' : 'error';
  const runtimeError =
    outcome === 'input'
      ? { line: m.currentLine ?? 0, message: `The program asked for input (syscall ${m.waitingService ?? 5}) but no more input lines were given. Use --input or --input-file.` }
      : m.error === null ? null : { line: m.error.line, message: formatRuntimeError(m.error) };
  // Note: syscall 5 waiting is reported above; syscalls 6, 7, 8 and 12 wait the same way.
  return {
    ok: outcome === 'exited',
    outcome,
    settings,
    exitCode: m.exitCode,
    errors: [],
    runtimeError,
    console: m.consoleText,
    totals: {
      instructions: chosen.instructions,
      cycles: chosen.totalCycles,
      forwardingOn: on.totalCycles,
      forwardingOff: off.totalCycles,
      stallCycles: chosen.stallCycles,
      flushCycles: chosen.flushCycles,
    },
    ghosts: { total: chosen.hazards.length, groups },
  };
}
/** Plain-text report for the terminal. Errors are formatted separately (stderr). */
export function formatText(r: Report, file = 'program'): string {
  const out: string[] = [];
  if (r.console !== '') out.push(r.console.endsWith('\n') ? r.console.slice(0, -1) : r.console, '');
  if (r.totals !== null) {
    const t = r.totals;
    out.push(
      `Instructions: ${t.instructions}`,
      `Cycles (forwarding ${r.settings.forwarding ? 'on' : 'off'}, branches decided in ${r.settings.branch}${r.settings.delayed ? ', delayed branching' : ''}${r.settings.predictor.kind === 'none' ? '' : `, ${r.settings.predictor.kind} predictor x${r.settings.predictor.entries}`}): ${t.cycles}`,
      `  forwarding on: ${t.forwardingOn}, forwarding off: ${t.forwardingOff}`,
      `  stall cycles: ${t.stallCycles}, flush cycles: ${t.flushCycles}`,
      '',
      `Ghosts: ${r.ghosts.total} in ${r.ghosts.groups.length} group${r.ghosts.groups.length === 1 ? '' : 's'}`,
    );
    for (const g of r.ghosts.groups) out.push(`  [${g.badge}]${g.count > 1 ? ` x${g.count}` : ''} ${g.sentence}`);
  }
  return out.join('\n') + '\n';
}
/** Error lines for stderr: "file:line:column: message". */
export function formatErrors(r: Report, file: string): string[] {
  if (r.outcome === 'assembly-error') return r.errors.map((e) => `${file}:${e.line}:${e.column}: ${e.message}`);
  if (r.runtimeError !== null) return [`${file}: ${r.runtimeError.message}`];
  return [];
}
