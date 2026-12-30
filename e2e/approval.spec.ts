import { expect, test, type Page } from '@playwright/test';

function makePdfPayload(label: string): { name: string; mimeType: string; buffer: Buffer } {
  const safe = label.replace(/[^\x20-\x7e]/g, '');
  const stream = `BT /F1 12 Tf 40 720 Td (${safe}) Tj ET`;
  const pdf = [
    '%PDF-1.7',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    `5 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`,
    '%%EOF',
  ].join('\n');
  return {
    name: `${safe.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
    mimeType: 'application/pdf',
    buffer: Buffer.from(pdf, 'utf8'),
  };
}

async function signInAs(page: Page, buttonLabel: string): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: buttonLabel }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}

async function signOut(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'IMS Core' })).toBeVisible();
}

async function approveOpenRequestAs(
  page: Page,
  accountButton: string,
  title: string,
  expectedNextBadge: string,
): Promise<void> {
  await signInAs(page, accountButton);
  await page.getByRole('link', { name: 'Approval Inbox' }).click();
  const row = page.locator('tbody tr', { hasText: title }).first();
  await expect(row).toBeVisible();
  await row.locator('a').first().click();
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('button', { name: 'Confirm Approval' }).click();
  await expect(page.locator('.badge', { hasText: expectedNextBadge }).first()).toBeVisible();
  await signOut(page);
}

test('full lifecycle: upload -> publish -> amend -> delete, plus reject and resubmit', async ({
  page,
}) => {
  const stamp = Date.now();
  const primaryTitle = `E2E Safety Procedure ${stamp}`;
  const amendedTitle = `E2E Safety Procedure Rev 2 ${stamp}`;
  const rejectTitle = `E2E Reject Check ${stamp}`;

  // 1. Upload and submit primary document as Demo User.
  await signInAs(page, 'User (Mines)');
  await page
    .getByRole('complementary', { name: 'Main navigation' })
    .getByRole('link', { name: 'Upload Document' })
    .click();
  await page.getByLabel(/Document Title/).fill(primaryTitle);
  await page.getByLabel(/Section/).selectOption({ index: 1 });
  await page.getByLabel(/Standard/).selectOption({ index: 1 });
  await page.getByLabel(/Category/).selectOption({ index: 1 });
  await page.locator('#upload-file').setInputFiles(makePdfPayload(primaryTitle));
  await page.getByRole('button', { name: 'Save & Submit for Approval' }).click();
  await expect(page.getByRole('heading', { name: primaryTitle })).toBeVisible();
  const primaryUrl = page.url();
  await signOut(page);

  // 2. Approve through HOD -> MR -> IMS Admin.
  await approveOpenRequestAs(page, 'HOD (Mines)', primaryTitle, 'Pending MR');
  await approveOpenRequestAs(page, 'MR (Unit-I/II)', primaryTitle, 'Pending IMS Admin');
  await approveOpenRequestAs(page, 'IMS Admin', primaryTitle, 'Approved');

  // 3. Verify published and create amendment as User.
  await signInAs(page, 'User (Mines)');
  await page.goto(primaryUrl);
  await expect(page.locator('.badge', { hasText: 'Published' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Request Amendment' }).click();
  await page.getByLabel(/Revised Title/).fill(amendedTitle);
  await page.getByLabel(/Reason for Amendment/).fill('Updated safety checklist');
  await page.locator('#amend-file').setInputFiles(makePdfPayload(amendedTitle));
  await page.getByRole('button', { name: 'Create Amendment Draft' }).click();
  await expect(page.getByText('Revise Rejected Draft').or(page.getByText('Edit Draft'))).toBeVisible();
  await page.getByRole('button', { name: 'Submit for Approval' }).click();
  await expect(page.getByRole('link', { name: /View Open Request/ })).toBeVisible();
  await signOut(page);

  // 4. Approve amendment through all three levels.
  await approveOpenRequestAs(page, 'HOD (Mines)', amendedTitle, 'Pending MR');
  await approveOpenRequestAs(page, 'MR (Unit-I/II)', amendedTitle, 'Pending IMS Admin');
  await approveOpenRequestAs(page, 'IMS Admin', amendedTitle, 'Approved');

  // 5. Request deletion of published amended document.
  await signInAs(page, 'User (Mines)');
  await page.goto(primaryUrl);
  await expect(page.getByRole('heading', { name: amendedTitle })).toBeVisible();
  await expect(page.locator('.badge', { hasText: 'Superseded' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Request Deletion' }).click();
  await page.getByLabel(/Reason for Deletion/).fill('Superseded by consolidated procedure');
  await page.getByRole('button', { name: 'Submit Deletion Request' }).click();
  await expect(page.getByRole('link', { name: /View Open Request/ })).toBeVisible();
  await signOut(page);

  // 6. Approve deletion through all three levels.
  await approveOpenRequestAs(page, 'HOD (Mines)', amendedTitle, 'Pending MR');
  await approveOpenRequestAs(page, 'MR (Unit-I/II)', amendedTitle, 'Pending IMS Admin');
  await approveOpenRequestAs(page, 'IMS Admin', amendedTitle, 'Approved');

  // Verify deleted state.
  await signInAs(page, 'IMS Admin');
  await page.goto(primaryUrl);
  await expect(page.locator('.badge', { hasText: 'Deleted' }).first()).toBeVisible();
  await signOut(page);

  // 7. Reject and resubmit flow.
  await signInAs(page, 'User (Mines)');
  await page
    .getByRole('complementary', { name: 'Main navigation' })
    .getByRole('link', { name: 'Upload Document' })
    .click();
  await page.getByLabel(/Document Title/).fill(rejectTitle);
  await page.getByLabel(/Section/).selectOption({ index: 1 });
  await page.getByLabel(/Standard/).selectOption({ index: 1 });
  await page.getByLabel(/Category/).selectOption({ index: 1 });
  await page.locator('#upload-file').setInputFiles(makePdfPayload(rejectTitle));
  await page.getByRole('button', { name: 'Save & Submit for Approval' }).click();
  await expect(page.getByRole('heading', { name: rejectTitle })).toBeVisible();
  const rejectDocUrl = page.url();
  await signOut(page);

  // HOD rejects with remarks.
  await signInAs(page, 'HOD (Mines)');
  await page.getByRole('link', { name: 'Approval Inbox' }).click();
  await page.locator('tbody tr', { hasText: rejectTitle }).first().locator('a').first().click();
  await page.getByRole('button', { name: 'Reject' }).click();
  await page.getByLabel(/Reason for Rejection/).fill('Please clarify inspection frequency.');
  await page.getByRole('button', { name: 'Confirm Rejection' }).click();
  await expect(page.locator('.badge', { hasText: 'Rejected' }).first()).toBeVisible();
  await signOut(page);

  // User revises and resubmits -> restarts at Pending HOD.
  await signInAs(page, 'User (Mines)');
  await page.goto(rejectDocUrl);
  await expect(page.getByText('Revise Rejected Draft')).toBeVisible();
  const revisedRejectTitle = `${rejectTitle} (Revised)`;
  await page.getByLabel(/Revision Title/).fill(revisedRejectTitle);
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByText('Revision saved.')).toBeVisible();
  await page.getByRole('button', { name: 'Resubmit for Approval' }).click();
  await expect(page.getByRole('link', { name: /View Open Request/ })).toBeVisible();
  await signOut(page);

  // Verify it appears in HOD inbox again.
  await signInAs(page, 'HOD (Mines)');
  await page.getByRole('link', { name: 'Approval Inbox' }).click();
  await expect(page.locator('tbody tr', { hasText: revisedRejectTitle }).first()).toBeVisible();
});
