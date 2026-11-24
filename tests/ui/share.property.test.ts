// @vitest-environment node
// V7 (tasks.md 10.2): share link round trip for any string up to 200 KB, including lone surrogates. (v2 R8)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { decodeShare, encodeShare, MAX_DECODED_BYTES, payloadFromHash, shareUrl, ShareError } from '../../src/ui/share';

const roundTrip = async (s: string) => decodeShare(await encodeShare(s));
const codeUnits = (max: number) => fc.array(fc.integer({ min: 0, max: 0xffff }), { maxLength: max }).map((a) => String.fromCharCode(...a));

describe('V7: share round trip', () => {
  it('any short string, including lone surrogates and control characters', async () => {
    await fc.assert(fc.asyncProperty(fc.oneof(fc.string({ maxLength: 400 }), fc.string({ unit: 'binary', maxLength: 400 }), codeUnits(400)), async (s) => {
      expect(await roundTrip(s)).toBe(s);
    }), { numRuns: 300 });
  });
  it('MIPS-like source with unicode in comments', async () => {
    await fc.assert(fc.asyncProperty(fc.array(fc.constantFrom('main:', '  lw $t0, 0($a0)', '# 幽霊 👻', '\t.asciiz "a\\n"', '', '\r'), { maxLength: 200 }), async (lines) => {
      const s = lines.join('\n');
      expect(await roundTrip(s)).toBe(s);
    }), { numRuns: 100 });
  });
  it('strings up to 200 KB (200,000 UTF-16 units), random and repetitive', async () => {
    await fc.assert(fc.asyncProperty(fc.integer({ min: 100_000, max: 200_000 }), fc.integer(), async (n, seed) => {
      let x = seed | 0 || 1;
      const rnd = () => ((x = (Math.imul(x, 1103515245) + 12345) | 0) >>> 16) & 0xffff;
      let random = ''; // many lone surrogates
      for (let i = 0; i < n; i += 5000) random += String.fromCharCode(...Array.from({ length: Math.min(5000, n - i) }, rnd));
      expect(await roundTrip(random)).toBe(random);
      const text = 'addu $t0, $t1, $t2 # ghost\n'.repeat(Math.ceil(n / 27)).slice(0, n);
      const link = await encodeShare(text);
      expect(link.length).toBeLessThan(2000); // compresses
      expect(await decodeShare(link)).toBe(text);
    }), { numRuns: 5 });
  });
  it('exactly 200,000 characters of ASCII', async () => {
    const s = 'x'.repeat(200_000);
    expect(await roundTrip(s)).toBe(s);
  });
  it('is deterministic and url safe', async () => {
    const s = 'li $v0, 10\nsyscall ~~~ ???>>>';
    const a = await encodeShare(s);
    expect(await encodeShare(s)).toBe(a);
    expect(a).toMatch(/^[ab][A-Za-z0-9_-]*$/);
  });
});

describe('decode rejects bad input without throwing anything else', () => {
  it('garbage payloads give a ShareError', async () => {
    await fc.assert(fc.asyncProperty(fc.string({ maxLength: 200 }), async (s) => {
      try {
        await decodeShare(s);
      } catch (e) {
        expect(e).toBeInstanceOf(ShareError);
      }
    }), { numRuns: 300 });
    for (const bad of ['', 'z', 'a', 'a!!!', 'aAAAA', 'bAAAA']) await expect(decodeShare(bad)).rejects.toBeInstanceOf(ShareError);
  });
  it('refuses to inflate past 1 MiB', async () => {
    const big = 'a'.repeat(MAX_DECODED_BYTES + 1);
    const link = await encodeShare(big);
    expect(link.length).toBeLessThan(5000);
    await expect(decodeShare(link)).rejects.toThrow(/1 MiB/);
  });
});

describe('hash helpers', () => {
  it('builds and reads the hash', () => {
    expect(shareUrl('https://x.test/haunted-pipeline/', 'aBC')).toBe('https://x.test/haunted-pipeline/#code=aBC');
    expect(shareUrl('https://x.test/p/#old', 'aBC')).toBe('https://x.test/p/#code=aBC');
    expect(payloadFromHash('#code=aBC')).toBe('aBC');
    expect(payloadFromHash('#editor-input')).toBeNull();
    expect(payloadFromHash('')).toBeNull();
  });
});
