// v4 R6.2, R6.5 to R6.7: the grade subcommand on the example pack, its formats and its error codes.
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cli } from '../helpers/cliRun';

const PACK = resolve(__dirname, '../../docs/examples/sum-pack');
const SUBS = resolve(__dirname, '../../docs/examples/submissions');
describe('haunted-pipeline grade', () => {
  it('grades the example pack: alice passes, bob, carol and dave fail for different reasons', () => {
    const r = cli(['grade', PACK, SUBS, '--json']);
    expect(r.code).toBe(1);
    const report = JSON.parse(r.out);
    const by = Object.fromEntries(report.submissions.map((s: { file: string }) => [s.file, s]));
    expect(Object.keys(by)).toEqual(['alice.s', 'bob.s', 'carol.asm', 'dave.s']);
    expect(by['alice.s'].score).toBe(1);
    expect(by['bob.s'].cases.map((c: { reason: string }) => c.reason)).toEqual(['wrong-output', 'pass', 'wrong-output']);
    expect(by['carol.asm'].cases[0].reason).toBe('cycle-limit');
    expect(by['dave.s'].cases[0].detail).toMatch(/line 5, column 20/);
  });
  it('writes Markdown to a file with --out, and exits 0 when everything passes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hp-grade-'));
    mkdirSync(join(dir, 'subs'));
    writeFileSync(join(dir, 'subs', 'good.s'), readFileSync(join(SUBS, 'alice.s')));
    writeFileSync(join(dir, 'subs', 'notes.txt'), 'not graded');
    const out = join(dir, 'report.md');
    const r = cli(['grade', PACK, join(dir, 'subs'), '--md', '--out', out]);
    expect(r.code).toBe(0);
    expect(existsSync(out)).toBe(true);
    expect(readFileSync(out, 'utf8')).toBe(r.out);
    expect(r.out).toContain('| good.s | 100% | 3/3 |');
    expect(r.out).not.toContain('notes.txt');
  });
  it('exits 2 with one message naming the problem for a bad pack, a missing folder or a bad option', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hp-grade-'));
    writeFileSync(join(dir, 'assignment.json'), JSON.stringify({ title: 'x', cases: [{ name: 'a', expected: 3 }] }));
    const bad = cli(['grade', dir, SUBS]);
    expect(bad.code).toBe(2);
    expect(bad.err).toContain('cases[0].expected must be a string');
    expect(cli(['grade', join(dir, 'nope'), SUBS]).err).toMatch(/must contain assignment.json/);
    expect(cli(['grade', PACK, join(dir, 'nope')]).code).toBe(2);
    expect(cli(['grade', PACK]).code).toBe(2);
    expect(cli(['grade', PACK, SUBS, '--xml']).code).toBe(2);
  });
});
