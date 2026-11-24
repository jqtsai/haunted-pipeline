// Finds anything in built files that could make a network request at runtime (tasks.md 23.2).
// tech.md: no runtime network calls, no external fonts or CDNs.

/** Namespace identifiers, not requests (createElementNS and inline SVG use them). */
export const ALLOWED_URLS: readonly string[] = ['http://www.w3.org/2000/svg'];

export interface Finding {
  file: string;
  match: string;
}

const RULES: readonly [string, RegExp][] = [
  // Also protocol-relative "//host.tld/..." (no \b: it may follow "(" as in url(//cdn...)).
  ['url', /(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}[^\s"'`)<>]*/gi],
  ['fetch', /(?<![.\w$])fetch\s*\(/g],
  ['xhr', /\bXMLHttpRequest\b/g],
  ['beacon', /\bsendBeacon\b/g],
  ['websocket', /\bWebSocket\b/g],
  ['eventsource', /\bEventSource\b/g],
  ['import-url', /\bimport\s*\(\s*['"`]https?:/g],
];

/**
 * The service worker (v3 R7) may call fetch(event.request): a same-origin cache miss, restricted
 * by its own fetch handler to URLs under the site base. Nothing else is allowed in any file.
 */
export const SW_ALLOWED_FETCH = 'fetch(event.request)';
export function scanForNetwork(file: string, rawText: string): Finding[] {
  const text = /(^|\/)sw\.js$/.test(file) ? rawText.split(SW_ALLOWED_FETCH).join('') : rawText;
  const findings: Finding[] = [];
  for (const [rule, re] of RULES) {
    for (const m of text.matchAll(re)) {
      if (rule === 'url' && ALLOWED_URLS.some((u) => m[0].startsWith(u) || m[0].startsWith(u.replace(/^https?:/, '')))) continue;
      findings.push({ file, match: `${rule}: ${m[0].slice(0, 80)}` });
    }
  }
  return findings;
}
