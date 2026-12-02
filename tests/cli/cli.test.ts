import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cli } from '../helpers/cliRun';
const fx = (n: string) => resolve(__dirname, '../fixtures', n);
const ex = (n: string) => resolve(__dirname, '../../src/examples', n);
const tmp = (name: string, text: string) => {
  const p = join(mkdtempSync(join(tmpdir(), 'hp-cli-')), name);
  writeFileSync(p, text);
  return p;
};
describe('CLI', () => {
  it('runs loop-sum: prints 55, totals and grouped ghosts, exit 0', () => {
    const r = cli([ex('loop-sum.s')]);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^55\n/);
    expect(r.out).toMatch(/forwarding on: 71, forwarding off: 106/);
    expect(r.out).toMatch(/\[BRANCH\] x10 /);
    expect(r.err).toBe('');
  });
  it('--json gives one parseable document', () => {
    const r = cli([ex('loop-sum.s'), '--json']);
    const j = JSON.parse(r.out);
    expect(r.code).toBe(0);
    expect(j.outcome).toBe('exited');
    expect(j.console).toBe('55');
    expect(j.totals.forwardingOn).toBe(71);
    expect(j.ghosts.groups.length).toBe(2);
  });
  it('--no-forwarding and --branch MEM change the cycle count, not the output', () => {
    const base = JSON.parse(cli([ex('loop-sum.s'), '--json']).out);
    const off = JSON.parse(cli([ex('loop-sum.s'), '--json', '--no-forwarding']).out);
    const mem = JSON.parse(cli([ex('loop-sum.s'), '--json', '--branch', 'MEM']).out);
    expect(off.console).toBe(base.console);
    expect(off.totals.cycles).toBe(base.totals.forwardingOff);
    expect(mem.console).toBe(base.console);
    expect(mem.settings.branch).toBe('MEM');
    expect(mem.totals.cycles).toBeGreaterThan(base.totals.cycles);
  });
  it('runs the course fixtures', () => {
    const q = cli([fx('shell-sort.s'), '--input', '8 5 3 9 -1 0 3 7 2']);
    expect(q.code).toBe(0);
    expect(q.out).toMatch(/^-1 0 2 3 3 5 7 9 \n/);
    expect(q.out).toMatch(/Cycles/);
    // 3^4 = 81.
    const f = cli([fx('fast-power.s'), '--input', '3 4']);
    expect(f.code).toBe(0);
    expect(f.out).toMatch(/^81\n/);
    for (const e of ['array-copy.s', 'load-use.s']) expect(cli([ex(e)]).code).toBe(0);
  });
  it('passes --input to syscall 5 and exits 1 without it', () => {
    const p = tmp('in.s', '.text\nmain: li $v0, 5\nsyscall\nmove $a0, $v0\nli $v0, 1\nsyscall\nli $v0, 10\nsyscall\n');
    const ok = cli([p, '--input', '41']);
    expect(ok.code).toBe(0);
    expect(ok.out).toMatch(/^41\n/);
    const missing = cli([p]);
    expect(missing.code).toBe(1);
    expect(missing.err).toMatch(/--input/);
    // The CLI names its own flags, not the MCP tools' "input" argument.
    expect(missing.err).toContain('no more input lines were given. Use --input or --input-file.');
    expect(missing.err).not.toContain('"input" argument');
  });
  it('exits 1 with file:line:column for an assembly error', () => {
    const p = tmp('bad.s', '.text\nmain: frobnicate $t0\n');
    const r = cli([p]);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/bad\.s:2:\d+: /);
  });
  it('exits 1 for a runtime error naming the line', () => {
    const p = tmp('div.s', '.text\nmain: li $t0, 1\nli $t1, 0\ndiv $t2, $t0, $t1\nli $v0, 10\nsyscall\n');
    const r = cli([p]);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/Line 4/);
  });
  it('exits 1 for a missing file and for bad options', () => {
    expect(cli(['/nonexistent/x.s']).code).toBe(1);
    expect(cli([]).code).toBe(1);
    expect(cli([ex('loop-sum.s'), '--branch', 'WB']).code).toBe(1);
    expect(cli([ex('loop-sum.s'), '--bogus']).code).toBe(1);
    expect(cli([ex('loop-sum.s'), '--input', 'x']).code).toBe(1);
  });
  it('v4: runs the floating-point moving-average fixture with decimal input lines', () => {
    // y1 = 0.25 * 1.5 + 0.5 * 2.5 + 0.25 * 3.5 = 0.375 + 1.25 + 0.875 = 2.5 (all exact in binary).
    const r = cli([fx('fp-smooth.s'), '--input', '3 1.5 2.5 3.5']);
    expect(r.code).toBe(0);
    expect(r.out.startsWith('2.5 \n')).toBe(true);
    const bad = cli([fx('fp-smooth.s'), '--input', '2 x']);
    expect(bad.code).toBe(1);
    expect(bad.err).toMatch(/"x" is not a number/);
  });
  it('v4: --input-file feeds whole lines (syscall 8) and --delayed-branching runs delay slots', () => {
    const prog = tmp('rs.s', '.data\nbuf: .space 32\n.text\nmain: la $a0, buf\nli $a1, 32\nli $v0, 8\nsyscall\nla $a0, buf\nli $v0, 4\nsyscall\nli $v0, 10\nsyscall\n');
    const lines = tmp('in.txt', 'hello world\r\n');
    const r = cli([prog, '--input-file', lines, '--json']);
    expect(JSON.parse(r.out).console).toBe('hello world\n');
    const db = tmp('db.s', 'main: li $t0, 0\nj next\naddiu $t0, $t0, 7\nnext: move $a0, $t0\nli $v0, 1\nsyscall\nli $v0, 17\nli $a0, 4\nsyscall\n');
    expect(cli([db]).out.startsWith('0')).toBe(true);
    const on = cli([db, '--delayed-branching', '--json']);
    const report = JSON.parse(on.out);
    expect(report.console).toBe('7');
    expect(report.settings.delayed).toBe(true);
    expect(report.exitCode).toBe(4);
    expect(cli([prog, '--input-file', '/no/such/file']).code).toBe(1);
  });
  it('v4: --predictor turns taken-branch flushes into mispredict ghosts and reports the setting', () => {
    const none = JSON.parse(cli([ex('loop-sum.s'), '--json']).out);
    const two = JSON.parse(cli([ex('loop-sum.s'), '--predictor', '2bit', '--predictor-entries', '64', '--json']).out);
    expect(two.settings.predictor).toEqual({ kind: '2bit', entries: 64 });
    expect(two.console).toBe(none.console);
    expect(two.totals.forwardingOn).toBeLessThan(none.totals.forwardingOn);
    expect(two.ghosts.groups.some((g: { badge: string }) => g.badge === 'MISPREDICT')).toBe(true);
    expect(cli([ex('loop-sum.s'), '--predictor', '3bit']).code).toBe(1);
    expect(cli([ex('loop-sum.s'), '--predictor-entries', '3']).code).toBe(1);
  });
});
