// Keyboard shortcuts (R13.5). F-keys follow the design (F5 run, F10 step, Shift+F5 reset);
// Alt+letter alternatives exist because many laptop keyboards send media keys for F5/F10.
// Shortcuts never capture Tab, so focus is never trapped.

export interface ShortcutActions {
  assemble(): void;
  step(): void;
  runOrPause(): void;
  reset(): void;
  toggleForwarding(): void;
}

export interface Shortcut {
  keys: string;
  action: keyof ShortcutActions;
  /** Message key of the label (v3 R8). */
  label: string;
}

export const SHORTCUTS: readonly Shortcut[] = [
  { keys: 'Ctrl+Enter (⌘+Enter)', action: 'assemble', label: 'sc.assemble' },
  { keys: 'F10 / Alt+S', action: 'step', label: 'sc.step' },
  { keys: 'F5 / Alt+R', action: 'runOrPause', label: 'sc.run' },
  { keys: 'Shift+F5 / Alt+E', action: 'reset', label: 'sc.reset' },
  { keys: 'Alt+F', action: 'toggleForwarding', label: 'sc.forwarding' },
];

export function matchShortcut(e: Pick<KeyboardEvent, 'key' | 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>): keyof ShortcutActions | null {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') return 'assemble';
  if (e.key === 'F10' && !e.altKey) return 'step';
  if (e.key === 'F5' && e.shiftKey) return 'reset';
  if (e.key === 'F5') return 'runOrPause';
  if (e.altKey && !e.ctrlKey && !e.metaKey) {
    // e.code is layout-independent (Alt+S on macOS types "ß" in e.key).
    if (e.code === 'KeyS') return 'step';
    if (e.code === 'KeyR') return 'runOrPause';
    if (e.code === 'KeyE') return 'reset';
    if (e.code === 'KeyF') return 'toggleForwarding';
  }
  return null;
}

export function bindShortcuts(target: Document, actions: ShortcutActions): () => void {
  const onKey = (e: KeyboardEvent): void => {
    const action = matchShortcut(e);
    if (action === null) return;
    e.preventDefault();
    actions[action]();
  };
  target.addEventListener('keydown', onKey);
  return () => target.removeEventListener('keydown', onKey);
}
