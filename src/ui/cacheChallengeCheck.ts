// Cache challenge evaluation (v4 R4.6). Pure: assemble, run, then count misses with the level's cache
// (design.md section 5). The level's cache is used whatever the cache panel says, so a pass means the same
// thing everywhere.
import { assemble } from '../core/assembler';
import { simulateCache, type CacheStats } from '../core/cache';
import { messageText, runtimeErrorText } from './errorText';
import { Machine } from '../core/cpu/machine';
import type { CacheChallenge } from '../examples/cacheChallenges';
import { t } from './i18n';

export interface CacheChallengeResult {
  status: 'pass' | 'slow' | 'wrong-output' | 'asm-error' | 'run-error';
  misses: number | null;
  stats: CacheStats | null;
  output: string;
  message: string;
}
export function evaluateCacheChallenge(level: CacheChallenge, source: string): CacheChallengeResult {
  const asm = assemble(source);
  if (!asm.ok) {
    const e = asm.errors[0]!;
    return { status: 'asm-error', misses: null, stats: null, output: '', message: t('ch.asmError', { line: e.line, column: e.column, message: messageText(e) }) };
  }
  const m = new Machine(asm.program);
  m.run();
  const output = m.consoleText;
  if (m.status !== 'exited') {
    const why = m.error === null ? t('ch.stopped', { status: m.status }) : runtimeErrorText(m.error);
    return { status: 'run-error', misses: null, stats: null, output, message: t('ch.runError', { why }) };
  }
  const stats = simulateCache(m.trace, level.cache).stats;
  if (output !== level.expectedOutput) {
    return { status: 'wrong-output', misses: stats.misses, stats, output, message: t('ch.wrong', { output, expected: level.expectedOutput }) };
  }
  if (stats.misses > level.targetMisses) {
    return { status: 'slow', misses: stats.misses, stats, output, message: t('cc.slow', { misses: stats.misses, target: level.targetMisses }) };
  }
  return { status: 'pass', misses: stats.misses, stats, output, message: t('cc.pass', { misses: stats.misses, target: level.targetMisses }) };
}
