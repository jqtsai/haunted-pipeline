// Assignment packs for teacher mode (v4 R6.1, design.md section 7). Pure: no file system here.
//
// assignment.json:
//   { "title": "Sum of n numbers",
//     "forwarding": true,          // optional, default true
//     "branch": "ID",              // optional, "ID" (default) or "MEM"
//     "cycleLimit": 500,           // optional, for every case
//     "cases": [
//       { "name": "three numbers", "input": ["3", "1", "2", "3"], "expected": "6\n", "cycleLimit": 120 } ] }
// `input` is the input lines (one per read syscall, as in MARS): an array of strings or numbers, or one
// string whose lines are the input lines. It may be left out. Checked by hand, so every problem names
// its place in the JSON ("cases[2].expected").
export interface PackCase {
  name: string;
  input: string[];
  expected: string;
  cycleLimit: number | null;
}
export interface Pack {
  title: string;
  forwarding: boolean;
  branch: 'ID' | 'MEM';
  cycleLimit: number | null;
  cases: PackCase[];
}
export type PackResult = { ok: true; pack: Pack } | { ok: false; message: string; path: string };

class PackError extends Error {
  constructor(readonly path: string, message: string) {
    super(message);
  }
}
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const describe = (v: unknown): string => (v === null ? 'null' : Array.isArray(v) ? 'an array' : typeof v === 'object' ? 'an object' : `a ${typeof v}`);
function limit(v: unknown, path: string): number | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new PackError(path, `must be a positive whole number of cycles, found ${describe(v)}${typeof v === 'number' ? ` ${v}` : ''}`);
  return v;
}
function lines(v: unknown, path: string): string[] {
  if (v === undefined || v === null) return [];
  if (typeof v === 'string') {
    const out = v.split(/\r\n|\n|\r/);
    if (out.length > 0 && out[out.length - 1] === '') out.pop();
    return out;
  }
  if (Array.isArray(v)) {
    return v.map((x, i) => {
      if (typeof x === 'string') return x;
      if (typeof x === 'number' && Number.isFinite(x)) return String(x);
      throw new PackError(`${path}[${i}]`, `must be a string or a number, found ${describe(x)}`);
    });
  }
  throw new PackError(path, `must be an array of input lines or a string, found ${describe(v)}`);
}
/** A field name as it appears in a path: plain names as they are, anything else quoted (found by V4-28 with ""). */
const field = (k: string): string => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : JSON.stringify(k));
const KNOWN = new Set(['title', 'forwarding', 'branch', 'cycleLimit', 'cases']);
const KNOWN_CASE = new Set(['name', 'input', 'expected', 'cycleLimit']);

/** Never throws. */
export function parsePack(text: string): PackResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { ok: false, path: '(file)', message: `assignment.json is not valid JSON: ${e instanceof Error ? e.message : 'parse error'}` };
  }
  return validatePack(data);
}
export function validatePack(data: unknown): PackResult {
  try {
    if (!isObject(data)) throw new PackError('(top level)', `must be an object, found ${describe(data)}`);
    for (const k of Object.keys(data)) if (!KNOWN.has(k)) throw new PackError(field(k), `is not a known field (title, forwarding, branch, cycleLimit, cases)`);
    if (typeof data['title'] !== 'string' || data['title'].trim() === '') throw new PackError('title', 'must be a non-empty string');
    const forwarding = data['forwarding'] ?? true;
    if (typeof forwarding !== 'boolean') throw new PackError('forwarding', `must be true or false, found ${describe(forwarding)}`);
    const branch = data['branch'] ?? 'ID';
    if (branch !== 'ID' && branch !== 'MEM') throw new PackError('branch', `must be "ID" or "MEM", found ${JSON.stringify(branch)}`);
    const cycleLimit = limit(data['cycleLimit'], 'cycleLimit');
    const cases = data['cases'];
    if (!Array.isArray(cases) || cases.length === 0) throw new PackError('cases', 'must be a non-empty array');
    const names = new Set<string>();
    const parsed = cases.map((c, i): PackCase => {
      const at = `cases[${i}]`;
      if (!isObject(c)) throw new PackError(at, `must be an object, found ${describe(c)}`);
      for (const k of Object.keys(c)) if (!KNOWN_CASE.has(k)) throw new PackError(`${at}.${field(k)}`, 'is not a known field (name, input, expected, cycleLimit)');
      if (typeof c['name'] !== 'string' || c['name'].trim() === '') throw new PackError(`${at}.name`, 'must be a non-empty string');
      if (names.has(c['name'])) throw new PackError(`${at}.name`, `repeats the case name ${JSON.stringify(c['name'])}`);
      names.add(c['name']);
      if (typeof c['expected'] !== 'string') throw new PackError(`${at}.expected`, `must be a string (the expected console output), found ${describe(c['expected'])}`);
      return { name: c['name'], input: lines(c['input'], `${at}.input`), expected: c['expected'], cycleLimit: limit(c['cycleLimit'], `${at}.cycleLimit`) };
    });
    return { ok: true, pack: { title: data['title'], forwarding, branch, cycleLimit, cases: parsed } };
  } catch (e) {
    if (e instanceof PackError) return { ok: false, path: e.path, message: `${e.path} ${e.message}` };
    return { ok: false, path: '(top level)', message: 'assignment.json could not be read' };
  }
}
