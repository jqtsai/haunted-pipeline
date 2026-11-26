// One plain sentence per hazard (R9.6, design.md §7). Pure, so it is property-tested (P19).
//
// product.md: every hazard appears as a ghost with one sentence naming the two source lines and
// the register involved. The sentence starts with the kind in plain words, then names the
// consumer by what it is: "the branch", "the jr", "the store", "the syscall", or "line N".
// v3 R8: the words come from the message catalogue (English and Traditional Chinese); the
// placeholders ({label}, {subject}, {reg}, {source}, {lost}...) are the same in both.
import { registerName, type Op } from '../core/isa';
import type { Hazard, HazardKind } from '../core/pipeline';
import { en } from './i18n/langs/en';
import { t, tn } from './i18n';
/** English kind names (used by tests and the CLI default); the UI uses kindLabel(). */
export const KIND_LABEL: Readonly<Record<HazardKind, string>> = {
  raw: en['g.kind.raw'],
  'load-use': en['g.kind.load-use'],
  'branch-data': en['g.kind.branch-data'],
  control: en['g.kind.control'],
  mispredict: en['g.kind.mispredict'],
};
export const kindLabel = (kind: HazardKind): string => t(`g.kind.${kind}`);
/** Short text badges shown on ghosts and in the list (R13.3: kinds are not color-only). Not translated. */
export const KIND_BADGE: Readonly<Record<HazardKind, string>> = {
  raw: 'RAW',
  'load-use': 'LOAD',
  'branch-data': 'BRANCH',
  control: 'FLUSH',
  mispredict: 'MISPREDICT',
};
const BRANCHES: ReadonlySet<Op> = new Set<Op>(['beq', 'bne', 'blez', 'bgtz', 'bltz', 'bgez', 'bc1t', 'bc1f']);
const STORES: ReadonlySet<Op> = new Set<Op>(['sw', 'sb']);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** MARS's zero check inside a div/rem rd, rs, rt expansion (mips-subset.md, Pseudo-instructions). */
export const isDivCheck = (op: Op, pseudo: string | undefined): boolean => op === 'bne' && (pseudo === 'div' || pseudo === 'rem');
/** "the branch on line 9", "the jr on line 9", "the store on line 7", "the syscall on line 8", "line 6". */
export function consumerName(op: Op, line: number, pseudo?: string): string {
  if (isDivCheck(op, pseudo)) return t('g.the.divCheck', { line, pseudo: pseudo! });
  if (BRANCHES.has(op)) return t('g.the.branch', { line });
  if (op === 'jr') return t('g.the.jr', { line });
  if (STORES.has(op)) return t('g.the.store', { line });
  if (op === 'syscall') return t('g.the.syscall', { line });
  return t('g.the.line', { line });
}
/** Subject of a control hazard: the transfer itself. */
function transferName(op: Op, line: number): string {
  if (BRANCHES.has(op)) return t('g.the.branch', { line });
  if (op === 'jr') return t('g.the.jr', { line });
  return t('g.the.jump', { line });
}
function source(h: Hazard): string {
  return t(h.producerLine === h.consumerLine ? 'g.srcPseudo' : 'g.src', { line: h.producerLine });
}
export function ghostText(h: Hazard, config: { forwarding: boolean }): string {
  const label = kindLabel(h.kind);
  const subject = cap(consumerName(h.consumerOp, h.consumerLine, h.consumerPseudo));
  const reg = h.register === null ? '' : registerName(h.register);
  const lost = tn('unit.cycle', h.cyclesLost);
  const fix = h.wouldForwardingFix ? t('g.fix') : '';
  switch (h.kind) {
    case 'raw':
      return t('g.raw', { label, subject, reg, source: source(h), lost, fix });
    case 'load-use': {
      const needs = STORES.has(h.consumerOp) ? t('g.needsStore', { reg }) : t('g.uses', { reg });
      if (config.forwarding) return t('g.loaduseOn', { label, subject, needs, source: source(h), lost });
      const tail = h.wouldForwardingFix ? fix : t('g.fixShorten');
      return t('g.loaduseOff', { label, subject, needs, source: source(h), lost, tail });
    }
    case 'branch-data': {
      const purpose = t(h.consumerOp === 'jr' ? 'g.purposeJr' : 'g.purposeDecide');
      return t('g.branchData', { label, subject, reg, source: source(h), purpose, lost, fix });
    }
    case 'mispredict': {
      // v4 R5.3: a different ghost for a mispredict flush, naming the branch, the predictor and the entry.
      const p = h.prediction;
      if (isDivCheck(h.producerOp, h.producerPseudo)) {
        // Found by the pipeline-reviewer agent: name MARS's zero check, not a branch the student never wrote.
        return t('g.mispredictDivCheck', {
          label, line: h.producerLine, pseudo: h.producerPseudo!,
          predicted: t(p?.predicted === true ? 'g.predTaken' : 'g.predNotTaken'),
          predictor: p === undefined ? '' : t('g.predictorEntry', { predictor: t(`pred.${p.kind}`), index: p.index }),
          thrown: tn('g.thrown', h.cyclesLost), lost, next: h.consumerLine,
        });
      }
      return t('g.mispredict', {
        label,
        subject: cap(transferName(h.producerOp, h.producerLine)),
        predicted: t(p?.predicted === true ? 'g.predTaken' : 'g.predNotTaken'),
        actual: t(p?.taken === true ? 'g.wasTaken' : 'g.wasNotTaken'),
        predictor: p === undefined ? '' : t('g.predictorEntry', { predictor: t(`pred.${p.kind}`), index: p.index }),
        thrown: tn('g.thrown', h.cyclesLost),
        lost,
        line: h.consumerLine,
      });
    }
    case 'control': {
      // mips-subset.md: MARS expands div/rem rd, rs, rt with a zero check that branches over a break.
      if (h.producerPseudo === 'div' || h.producerPseudo === 'rem') {
        return t('g.controlDivCheck', { label, line: h.producerLine, pseudo: h.producerPseudo, thrown: tn('g.thrown', h.cyclesLost), lost, next: h.consumerLine });
      }
      const what = t(BRANCHES.has(h.producerOp) ? 'g.taken' : 'g.changedPc');
      const thrown = tn('g.thrown', h.cyclesLost);
      return t('g.control', { label, subject: cap(transferName(h.producerOp, h.producerLine)), what, thrown, lost, line: h.consumerLine });
    }
  }
}
