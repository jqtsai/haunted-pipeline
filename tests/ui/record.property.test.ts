// V4-31 (design.md section 10): recording mode is on only for record=1.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { firstRecordingCodeLine, parseRecordMode } from '../../src/ui/record';

describe('recording mode', () => {
  it('V4-31: true exactly when the query has a record parameter equal to 1', () => {
    expect(parseRecordMode('?record=1')).toBe(true);
    expect(parseRecordMode('?lang=zh&record=1')).toBe(true);
    for (const q of ['', '?record=0', '?record=true', '?record', '?Record=1', '?recording=1', '#record=1']) expect(parseRecordMode(q), q).toBe(false);
    fc.assert(
      fc.property(fc.dictionary(fc.stringMatching(/^[a-z]{1,8}$/), fc.stringMatching(/^[a-z0-9]{0,4}$/)), (params) => {
        const q = `?${new URLSearchParams(params).toString()}`;
        expect(parseRecordMode(q)).toBe(params['record'] === '1');
      }),
      { numRuns: 500 },
    );
    fc.assert(fc.property(fc.string(), (s) => {
      expect(typeof parseRecordMode(s)).toBe('boolean');
    }), { numRuns: 500 });
  });

  it('starts the recording editor at the first instruction, not the header comment', () => {
    expect(firstRecordingCodeLine('# title\n\n.text\n.globl main\nmain:\n  addiu $t0, $zero, 1 # code')).toBe(6);
    expect(firstRecordingCodeLine('# title\n.data\nx: .word 1\n.text\nmain: addiu $v0, $zero, 10')).toBe(5);
    expect(firstRecordingCodeLine('# comments only\n.data\nlabel:')).toBe(1);
  });
});
