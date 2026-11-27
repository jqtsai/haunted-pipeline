// Shared helpers for the e2e specs (not a spec itself: playwright.config.ts matches *.spec.ts).
import type { Page } from '@playwright/test';
export type Disclosure = 'advanced' | 'fpregisters' | 'memory' | 'predictor' | 'cache' | 'challenges';
/** v6 R2: opens a collapsed section when it is closed; leaves it alone when something already opened it. */
export async function openDisclosure(page: Page, name: Disclosure): Promise<void> {
  const details = page.locator(`#d-${name}`);
  if (!(await details.evaluate((d) => (d as HTMLDetailsElement).open))) await details.locator(':scope > summary').click();
}
