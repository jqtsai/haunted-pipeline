// Recording mode for the demo video (v4 R9.2, design.md section 9). Pure: decides from the query string
// whether the page is in recording mode. main.ts then adds class "record" to <html>, and theme.css fixes
// the layout to 1280 x 720, enlarges fonts and hides non-essential UI.
export function parseRecordMode(search: string): boolean {
  try {
    return new URLSearchParams(search).getAll('record').includes('1');
  } catch {
    return false;
  }
}
