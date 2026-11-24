// v3 R6: open a file, reject a bad one, drop a file on the editor, download the editor text.
import { expect, test } from '@playwright/test';
test('open, reject, drop and download', async ({ page }) => {
  await page.goto('./');
  await page.locator('#file-input').setInputFiles({ name: 'mine.s', mimeType: 'text/plain', buffer: Buffer.from('li $v0, 10\nsyscall\n') });
  await expect(page.locator('textarea').first()).toHaveValue('li $v0, 10\nsyscall\n');
  await page.locator('#file-input').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from([1, 2, 3]) });
  await expect(page.locator('#file-status')).toContainText('not a MIPS source file');
  await expect(page.locator('#live-alert')).toContainText('not a MIPS source file');
  await page.locator('#file-input').setInputFiles({ name: 'big.s', mimeType: 'text/plain', buffer: Buffer.alloc(201 * 1024, 'a') });
  await expect(page.locator('#file-status')).toContainText('larger than 200 KB');
  // drop
  const dt = await page.evaluateHandle(() => {
    const d = new DataTransfer();
    d.items.add(new File(['li $v0, 1\n'], 'dropped.asm', { type: 'text/plain' }));
    return d;
  });
  await page.locator('#editor-mount').dispatchEvent('drop', { dataTransfer: dt });
  await expect(page.locator('textarea').first()).toHaveValue('li $v0, 1\n');
  // download
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#download-file').click()]);
  expect(download.suggestedFilename()).toBe('program.s');
  const { readFileSync } = await import('node:fs');
  expect(readFileSync((await download.path())!, 'utf8')).toBe('li $v0, 1\n');
});
