// Pure helpers for the offline app (v3 R7): paths under the Vite base, the precache list and its validation.
// The Vite plugin in vite.config.ts and tests/pwa use the same functions.

/** Joins a base ("/haunted-pipeline/") and a relative path without doubling slashes. */
export function withBase(base: string, path: string): string {
  const b = base.endsWith('/') ? base : `${base}/`;
  return b + path.replace(/^\.?\/+/, '');
}
/** Files that must not be cached: the worker itself and source maps. */
export const isPrecacheable = (rel: string): boolean => rel !== 'sw.js' && !rel.endsWith('.map');
/** Absolute (base-prefixed) URLs for the built files, plus the base itself for navigations. Sorted, no duplicates. */
export function precacheList(files: readonly string[], base: string): string[] {
  const urls = new Set<string>([withBase(base, '')]);
  for (const f of files) if (isPrecacheable(f)) urls.add(withBase(base, f));
  return [...urls].sort();
}
/** Problems with a precache list: entries outside the base, or entries with no built file. */
export function validatePrecache(list: readonly string[], base: string, exists: (relative: string) => boolean): string[] {
  const root = withBase(base, '');
  const problems: string[] = [];
  for (const url of list) {
    if (!url.startsWith(root)) problems.push(`${url} is outside ${root}`);
    else {
      const rel = url.slice(root.length);
      if (rel !== '' && !exists(rel)) problems.push(`${url} is not in the build`);
    }
  }
  return problems;
}
export interface WebManifest {
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: 'standalone';
  background_color: string;
  theme_color: string;
  icons: { src: string; sizes: string; type: string; purpose: string }[];
}
export function buildManifest(base: string, colors: { background: string; theme: string }): WebManifest {
  return {
    name: 'Haunted Pipeline: a MIPS pipeline simulator',
    short_name: 'Haunted Pipeline',
    description: 'Browser-only MIPS simulator that shows every pipeline hazard as a ghost. Works offline.',
    start_url: withBase(base, ''),
    scope: withBase(base, ''),
    display: 'standalone',
    background_color: colors.background,
    theme_color: colors.theme,
    icons: [
      { src: withBase(base, 'icons/icon-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: withBase(base, 'icons/icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: withBase(base, 'icons/icon.svg'), sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
}
