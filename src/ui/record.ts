// Recording mode for the demo video (v4 R9.2; v7 polish item 3).
// Query parsing and the first-code-line scan stay pure so their edge cases are unit-tested.
export function parseRecordMode(search: string): boolean {
  try {
    return new URLSearchParams(search).getAll('record').includes('1');
  } catch {
    return false;
  }
}

/** First source line that contains an instruction after comments, directives and label-only lines. */
export function firstRecordingCodeLine(source: string): number {
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i++) {
    let text = lines[i]!.split('#', 1)[0]!.trim();
    if (text === '' || text.startsWith('.')) continue;
    text = text.replace(/^[A-Za-z_.$][\w.$]*:\s*/, '').trim();
    if (text !== '' && !text.startsWith('.')) return i + 1;
  }
  return 1;
}
