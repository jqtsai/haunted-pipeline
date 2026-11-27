// Disclosures that open by themselves only when they matter (v6 R2.3, R2.4; design.md section 4).
// The state is pure (DisclosureState) so a property test can drive it; bindDisclosure ties it to a <details>.
/** V6-1: the user's choice wins; with none, the section is open exactly when it matters. */
export const disclosureOpen = (matters: boolean, userChoice: boolean | null): boolean => userChoice ?? matters;
export class DisclosureState {
  private matters = false;
  private choice: boolean | null = null;
  private set = false;
  /** Whether the section should be open now. */
  get open(): boolean {
    return disclosureOpen(this.matters, this.choice);
  }
  /** The condition that matters was evaluated. A change clears the user's choice (V6-2). Returns the new open state. */
  update(matters: boolean): boolean {
    if (matters !== this.matters) this.choice = null;
    this.matters = matters;
    this.set = this.open;
    return this.set;
  }
  /** The element reports its open state after a toggle. A state that differs from the last one we set is the user's. */
  toggled(open: boolean): void {
    if (open !== this.set) this.choice = open;
    this.set = open;
  }
}
export interface DisclosureBinding {
  update(matters: boolean): void;
  unbind(): void;
}
export function bindDisclosure(details: HTMLDetailsElement): DisclosureBinding {
  const state = new DisclosureState();
  const onToggle = (): void => state.toggled(details.open);
  details.addEventListener('toggle', onToggle);
  return {
    update(matters) {
      const open = state.update(matters);
      if (details.open !== open) details.open = open;
    },
    unbind: () => details.removeEventListener('toggle', onToggle),
  };
}
