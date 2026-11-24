// Share link codec (v2 R8): editor text -> CompressionStream('deflate') -> base64url, kept in the URL
// hash. No server. Format: one format character, then base64url of the deflated bytes.
//   'a' = UTF-8 bytes (used when the text is well-formed Unicode)
//   'b' = UTF-16LE bytes (used when the text has a lone surrogate, which UTF-8 cannot carry),
// so every JavaScript string round-trips exactly. The format character also lets a later encoding
// change keep old links readable.
export const HASH_KEY = '#code=';
/** Decoding never produces more than this (R8.3): a hostile link cannot inflate to gigabytes. */
export const MAX_DECODED_BYTES = 1024 * 1024;
/** Above this many characters some chat apps cut links; the UI says so. */
export const LONG_LINK_CHARS = 8000;

export class ShareError extends Error {}

export function shareSupported(): boolean {
  return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
}

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) throw new ShareError('The link is damaged (not valid base64url).');
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function readAll(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      throw new ShareError('The link expands to more than 1 MiB, which is more than this app accepts.');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

async function pipe(bytes: Uint8Array<ArrayBuffer>, transform: CompressionStream | DecompressionStream, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const reading = readAll(transform.readable, limit);
  const writer = transform.writable.getWriter();
  // A damaged input rejects the write; the same failure reaches the reader, so it is reported once.
  const writing = writer.write(bytes).then(() => writer.close());
  writing.catch(() => undefined);
  try {
    return await reading;
  } finally {
    await writing.catch(() => undefined);
  }
}

export async function encodeShare(text: string): Promise<string> {
  if (!shareSupported()) throw new ShareError('This browser cannot create share links (no CompressionStream).');
  let format: 'a' | 'b';
  let bytes: Uint8Array<ArrayBuffer>;
  if (LONE_SURROGATE.test(text)) {
    format = 'b';
    bytes = new Uint8Array(text.length * 2);
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      bytes[2 * i] = c & 0xff;
      bytes[2 * i + 1] = c >> 8;
    }
  } else {
    format = 'a';
    bytes = new TextEncoder().encode(text);
  }
  const packed = await pipe(bytes, new CompressionStream('deflate'), Number.POSITIVE_INFINITY);
  return format + toBase64Url(packed);
}

export async function decodeShare(payload: string): Promise<string> {
  if (!shareSupported()) throw new ShareError('This browser cannot open share links (no DecompressionStream).');
  const format = payload.charAt(0);
  if (format !== 'a' && format !== 'b') throw new ShareError('The link is damaged or from a newer version.');
  const packed = fromBase64Url(payload.slice(1));
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = await pipe(packed, new DecompressionStream('deflate'), MAX_DECODED_BYTES);
  } catch (e) {
    if (e instanceof ShareError) throw e;
    throw new ShareError('The link is damaged (it could not be decompressed).');
  }
  if (format === 'a') {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new ShareError('The link is damaged (the text is not valid UTF-8).');
    }
  }
  if (bytes.length % 2 !== 0) throw new ShareError('The link is damaged (odd length).');
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    const part: number[] = [];
    for (let j = i; j < Math.min(bytes.length, i + 0x8000); j += 2) part.push(bytes[j]! | (bytes[j + 1]! << 8));
    out += String.fromCharCode(...part);
  }
  return out;
}

/** The payload in a location hash such as "#code=a...", or null if the hash is not a share link. */
export function payloadFromHash(hash: string): string | null {
  return hash.startsWith(HASH_KEY) ? hash.slice(HASH_KEY.length) : null;
}

/** `href` with its hash replaced by the share payload. */
export function shareUrl(href: string, payload: string): string {
  const hashAt = href.indexOf('#');
  return `${hashAt < 0 ? href : href.slice(0, hashAt)}${HASH_KEY}${payload}`;
}
