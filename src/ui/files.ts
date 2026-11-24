// Open and save program files (v3 R6). Pure validation; the DOM wiring is in fileButtons.ts.
export const MAX_FILE_BYTES = 200 * 1024;
export const ALLOWED_EXTENSIONS: readonly string[] = ['s', 'asm', 'txt'];
export type FileCheck = { ok: true; text: string } | { ok: false; reason: string };
const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot + 1).toLowerCase();
};
/** Text files only: a known extension (or none), at most 200 KB, and no NUL byte. */
export function validateFile(name: string, size: number, text: string): FileCheck {
  const ext = extensionOf(name);
  if (ext !== '' && !ALLOWED_EXTENSIONS.includes(ext)) {
    return { ok: false, reason: `"${name}" is not a MIPS source file. Use .s, .asm or .txt.` };
  }
  if (size > MAX_FILE_BYTES || text.length > MAX_FILE_BYTES) {
    return { ok: false, reason: `"${name}" is larger than ${MAX_FILE_BYTES / 1024} KB.` };
  }
  if (text.includes('\u0000')) return { ok: false, reason: `"${name}" is not a text file.` };
  return { ok: true, text };
}
