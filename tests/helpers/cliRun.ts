import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
export const CLI = resolve(__dirname, '../../bin/haunted-pipeline.mjs');
export function cli(args: string[]) {
  const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
