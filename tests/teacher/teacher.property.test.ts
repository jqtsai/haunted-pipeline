// V4-28 to V4-30 (design.md section 10): teacher mode.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { compareOutput, gradeAll, gradeSubmission, normalizeOutput } from '../../src/teacher/grade';
import { parsePack, validatePack, type Pack } from '../../src/teacher/pack';
import { formatJson, formatMarkdown, formatText } from '../../src/teacher/report';

const SUM = `main: li $v0, 5\nsyscall\nmove $t0, $v0\nli $t1, 0\nloop: blez $t0, done\nli $v0, 5\nsyscall\naddu $t1, $t1, $v0\naddiu $t0, $t0, -1\nj loop\ndone: move $a0, $t1\nli $v0, 1\nsyscall\nli $v0, 10\nsyscall`;
const validPack = fc.record({
  title: fc.string({ minLength: 1 }).filter((s) => s.trim() !== ''),
  forwarding: fc.boolean(),
  branch: fc.constantFrom('ID' as const, 'MEM' as const),
  cycleLimit: fc.option(fc.integer({ min: 1, max: 10000 }), { nil: null }),
  cases: fc.uniqueArray(
    fc.record({
      name: fc.string({ minLength: 1 }).filter((s) => s.trim() !== ''),
      input: fc.array(fc.string().filter((s) => !/[\r\n]/.test(s)), { maxLength: 5 }),
      expected: fc.string(),
      cycleLimit: fc.option(fc.integer({ min: 1, max: 10000 }), { nil: null }),
    }),
    { minLength: 1, maxLength: 5, selector: (c) => c.name },
  ),
});

describe('teacher mode', () => {
  it('V4-28: parsing never throws on any JSON value, names a path when invalid, and a valid pack round-trips', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (v) => {
        const r = validatePack(v);
        if (!r.ok) {
          expect(r.path.length).toBeGreaterThan(0);
          expect(r.message.startsWith(r.path)).toBe(true);
        }
        expect(() => parsePack(JSON.stringify(v))).not.toThrow();
      }),
      { numRuns: 1000 },
    );
    fc.assert(fc.property(fc.string(), (text) => {
      expect(() => parsePack(text)).not.toThrow();
    }), { numRuns: 500 });
    fc.assert(
      fc.property(validPack, (p: Pack) => {
        const r = parsePack(JSON.stringify(p));
        expect(r).toEqual({ ok: true, pack: p });
      }),
      { numRuns: 300 },
    );
  });

  it('V4-28 (paths): each kind of mistake names its place in the JSON', () => {
    const base = { title: 'T', cases: [{ name: 'a', input: ['1'], expected: '1\n' }] };
    const bad = (patch: object) => parsePack(JSON.stringify({ ...base, ...patch }));
    expect(bad({ title: '' })).toMatchObject({ ok: false, path: 'title' });
    expect(bad({ branch: 'WB' })).toMatchObject({ ok: false, path: 'branch' });
    expect(bad({ cycleLimit: 0 })).toMatchObject({ ok: false, path: 'cycleLimit' });
    expect(bad({ cases: [] })).toMatchObject({ ok: false, path: 'cases' });
    expect(bad({ cases: [{ name: 'a', expected: 5 }] })).toMatchObject({ ok: false, path: 'cases[0].expected' });
    expect(bad({ cases: [{ name: 'a', expected: '' }, { name: 'a', expected: '' }] })).toMatchObject({ ok: false, path: 'cases[1].name' });
    expect(bad({ cases: [{ name: 'a', expected: '', input: [1, {}] }] })).toMatchObject({ ok: false, path: 'cases[0].input[1]' });
    expect(bad({ extra: 1 })).toMatchObject({ ok: false, path: 'extra' });
    expect(parsePack('{ nope')).toMatchObject({ ok: false, path: '(file)' });
    expect(parsePack(JSON.stringify({ ...base, cases: [{ name: 'a', input: '3\n1\n2\n', expected: '' }] }))).toMatchObject({ ok: true, pack: { cases: [{ input: ['3', '1', '2'] }] } });
  });

  it('V4-29: compareOutput is reflexive and ignores only line endings, trailing whitespace and trailing blank lines', () => {
    const text = fc.array(fc.stringMatching(/^[a-z0-9 -]{0,8}$/), { maxLength: 6 }).map((ls) => ls.join('\n'));
    fc.assert(
      fc.property(text, (s) => {
        expect(compareOutput(s, s)).toEqual({ equal: true });
        const noisy = s.split('\n').map((l) => `${l}  \t`).join('\r\n') + '\n\n';
        expect(compareOutput(s, noisy)).toEqual({ equal: true });
      }),
      { numRuns: 500 },
    );
    fc.assert(
      fc.property(text, fc.nat(), fc.constantFrom('x', '#', '0'), (s, pos, ch) => {
        const lines = normalizeOutput(s);
        const flat = lines.join('\n');
        // Change one non-space character in the content (if there is one).
        const spots = [...flat].map((c, i) => (c !== '\n' && c !== ' ' && c !== ch ? i : -1)).filter((i) => i >= 0);
        if (spots.length === 0) return;
        const i = spots[pos % spots.length]!;
        const changed = flat.slice(0, i) + ch + flat.slice(i + 1);
        const r = compareOutput(flat, changed);
        expect(r.equal).toBe(false);
        if (!r.equal) expect(r.line).toBe(flat.slice(0, i).split('\n').length);
      }),
      { numRuns: 500 },
    );
    expect(compareOutput('1\n2\n', '1\n')).toEqual({ equal: false, line: 2, expected: '2', actual: null });
    expect(compareOutput('a b', 'a  b')).toMatchObject({ equal: false }); // inner spaces count
  });

  it('V4-30: the score is passed over cases, grading is deterministic, and the JSON report parses back', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -1000, max: 1000 }), { maxLength: 6 }), fc.array(fc.boolean(), { minLength: 1, maxLength: 4 }), (values, rightAnswers) => {
        const sum = values.reduce((a, b) => (a + b) | 0, 0);
        const pack: Pack = {
          title: 'sum', forwarding: true, branch: 'ID', cycleLimit: null,
          cases: rightAnswers.map((right, i) => ({ name: `c${i}`, input: [String(values.length), ...values.map(String)], expected: String(right ? sum : sum + 1), cycleLimit: null })),
        };
        const a = gradeSubmission('x.s', SUM, pack);
        expect(a.passed).toBe(rightAnswers.filter(Boolean).length);
        expect(a.score).toBe(a.passed / a.total);
        expect(gradeSubmission('x.s', SUM, pack)).toEqual(a);
        const report = gradeAll(pack, [{ file: 'b.s', source: SUM }, { file: 'a.s', source: 'bogus' }]);
        expect(report.submissions.map((s) => s.file)).toEqual(['a.s', 'b.s']);
        expect(JSON.parse(formatJson(report))).toEqual(report);
        expect(formatMarkdown(report)).toContain('| a.s | 0% |');
        expect(formatText(report)).toContain(`b.s: ${a.passed}/${a.total}`);
        expect(report.allPassed).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('reports each failure reason', () => {
    // SUM takes 29 cycles on this input, over the limit of 20.
    const pack: Pack = { title: 't', forwarding: true, branch: 'ID', cycleLimit: 20, cases: [{ name: 'c', input: ['2', '1', '2'], expected: '3', cycleLimit: null }] };
    const reason = (src: string, p = pack) => gradeSubmission('f.s', src, p).cases[0]!.reason;
    expect(reason(SUM)).toBe('cycle-limit');
    expect(reason(SUM, { ...pack, cycleLimit: null })).toBe('pass');
    expect(reason('foo $t0')).toBe('assembly-error');
    expect(reason(`${'li $v0, 5\nsyscall\n'.repeat(4)}li $v0, 10\nsyscall`)).toBe('missing-input'); // 4 reads, 3 lines
    expect(reason('lw $t0, 1($zero)')).toBe('runtime-error');
    expect(reason('li $v0, 1\nli $a0, 4\nsyscall\nli $v0, 10\nsyscall', { ...pack, cycleLimit: null })).toBe('wrong-output');
    expect(reason('loop: j loop', { ...pack, cycleLimit: null })).toBe('step-limit');
  });
});
