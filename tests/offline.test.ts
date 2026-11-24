// tasks.md 23.2: the built site makes no network requests at runtime (R14.2, R14.3).
// The test builds the site into a temporary directory and scans every emitted file, so it
// checks exactly what ships (comments and dead code are already gone).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { scanForNetwork } from './helpers/networkScan';

describe('network scanner', () => {
  it('allows the SVG namespace string and nothing else', () => {
    expect(scanForNetwork('a.js', 'document.createElementNS("http://www.w3.org/2000/svg","svg")')).toEqual([]);
    expect(scanForNetwork('a.js', 'const ns=`http://www.w3.org/2000/svg`;')).toEqual([]);
    expect(scanForNetwork('a.html', '<script src="https://example.com/x.js"></script>')).not.toEqual([]);
    expect(scanForNetwork('a.html', '<link rel="stylesheet" href="https://fonts.example.com/a.css">')).not.toEqual([]);
    expect(scanForNetwork('a.css', '@import url(//cdn.example.com/x.css);')).not.toEqual([]);
    expect(scanForNetwork('a.js', 'fetch("/data.json")')).not.toEqual([]);
    expect(scanForNetwork('a.js', 'new XMLHttpRequest()')).not.toEqual([]);
    expect(scanForNetwork('a.js', 'navigator.sendBeacon(u)')).not.toEqual([]);
    expect(scanForNetwork('a.js', 'import("https://esm.sh/x")')).not.toEqual([]);
    // A method that happens to be called fetch is not a request.
    // Only the service worker may call fetch(event.request).
    expect(scanForNetwork('/sw.js', 'return fetch(event.request);')).toEqual([]);
    expect(scanForNetwork('/sw.js', 'fetch("/x")')).not.toEqual([]);
    expect(scanForNetwork('/assets/index.js', 'fetch(event.request)')).not.toEqual([]);
    expect(scanForNetwork('a.js', 'this.fetch(pc); obj.fetch(1)')).toEqual([]);
  });
});

describe('built site', () => {
  let dir = '';
  const files: string[] = [];

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'haunted-pipeline-dist-'));
    await build({ mode: 'production', logLevel: 'silent', build: { outDir: dir, emptyOutDir: true } });
    const walk = (d: string): void => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else files.push(p);
      }
    };
    walk(dir);
  }, 60_000);

  afterAll(() => {
    if (dir !== '') rmSync(dir, { recursive: true, force: true });
  });

  it('emits index.html, a script and a stylesheet', () => {
    expect(files.some((f) => f.endsWith('index.html'))).toBe(true);
    expect(files.some((f) => f.endsWith('.js'))).toBe(true);
    expect(files.some((f) => f.endsWith('.css'))).toBe(true);
  });

  it('contains no external URLs or network APIs', () => {
    const findings = files
      .filter((f) => /\.(html|js|css|svg|json|txt|webmanifest)$/.test(f))
      .flatMap((f) => scanForNetwork(f.slice(dir.length), readFileSync(f, 'utf8')));
    expect(findings).toEqual([]);
  });

  it('references its assets under the GitHub Pages base path', () => {
    const html = readFileSync(files.find((f) => f.endsWith('index.html'))!, 'utf8');
    expect(html).toMatch(/src="\/haunted-pipeline\/assets\/[^"]+\.js"/);
    expect(html).toMatch(/href="\/haunted-pipeline\/assets\/[^"]+\.css"/);
  });
});
