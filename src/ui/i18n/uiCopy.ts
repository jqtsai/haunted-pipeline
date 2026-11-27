// Browser-only v7 microcopy overrides.
// The CLI and MCP server share the base catalogues, so UI wording lives in this module imported
// only by DOM modules. Keys and placeholders remain the existing catalogue contract.
import { format, getLang, t, type Lang, type MessageKey, type Params } from './index';

type UiCopy = Partial<Record<MessageKey, string>>;

export const UI_COPY: Readonly<Partial<Record<Lang, UiCopy>>> = {
  en: {
    'editor.help': 'Paste MIPS here, or load an example. Tab moves to the next control.',
    'fwd.help': 'Forwards results sooner. Timing changes; answers do not.',
    'branch.help': 'Choose where conditional branches decide; jumps stay in ID.',
    'tl.note1': 'Follow each instruction across IF, ID, EX, MEM and WB.',
    'tt.help': 'Move cycle by cycle; every panel follows along.',
    'delay.help': 'Runs the instruction after each branch or jump before transferring.',
    'cache.note': 'Model data-cache hits and misses without changing program results.',
    'ch.intro': 'Edit a haunted program, keep its answer, and beat the cycle target.',
    'cc.intro': 'Keep the answer, change the code, and miss less.',
    'pred.help': 'Pick no predictor, 1-bit history, or 2-bit counters.',
  },
};

export function uiT(key: MessageKey, params?: Params): string {
  const text = UI_COPY[getLang()]?.[key];
  return text === undefined ? t(key, params) : format(text, params);
}
