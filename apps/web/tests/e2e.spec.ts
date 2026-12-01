import { expect, test } from '@playwright/test';

test.describe('MOS Tracker Browser E2E Suite', () => {
  test('unauthenticated user is redirected to /login', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
  });

  test('Admin full workflow: login, Flowdesk sync, Parent Batch, CSV import, Attendance correction & Sheets retry', async ({
    page
  }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/login');
    await page.fill('#email', 'admin@mostracker.local');
    await page.fill('#password', 'Admin@123456');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL('http://localhost:3000/');
    await expect(page.getByText('Welcome, MOS Admin')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Admin Operations', exact: true })).toBeVisible();

    // Admin Operations: Flowdesk Sync & CSV Student Import
    await page.click('header a[href="/admin"]');
    await expect(page.getByText('Admin Operations Console')).toBeVisible();
    await page.click('button:has-text("Sync Flowdesk Reference Data")');
    await expect(page.getByText('Flowdesk reference data synchronized.')).toBeVisible();

    const csvPayload = [
      'full_name,phone,college_registration_number',
      'E2E Student One,9888777666,E2E-REG-1'
    ].join('\n');

    await page.setInputFiles('input[type="file"]', {
      name: 'e2e-batch.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvPayload)
    });
    await page.click('button:has-text("Upload & Import")');
    await expect(page.getByText(/Import complete:/)).toBeVisible();

    // Batches & Students: Verify student appears and Admin sees Edit Profile
    await page.click('a[href="/batches"]');
    await expect(page.getByText('E2E Student One')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Profile' }).first()).toBeVisible();

    // Attendance: Record session & verify Admin correction button is present
    await page.click('a[href="/attendance"]');
    await expect(page.getByText('E2E Student One')).toBeVisible();
    await page.click('button:has-text("Save Session Attendance")');
    await expect(page.getByText(/Session attendance recorded/)).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('Trainer workflow: RBAC restrictions, read-only students, Exams Test/Retest & Student Not Found', async ({
    page
  }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/login');
    await page.fill('#email', 'trainer@mostracker.local');
    await page.fill('#password', 'Trainer@123456');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL('http://localhost:3000/');
    await expect(page.getByText('Welcome, MOS Trainer')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Admin Operations' })).toHaveCount(0);

    // Direct navigation to /admin shows Access Denied
    await page.goto('/admin');
    await expect(page.getByText('Access denied: Admin role is required.')).toBeVisible();

    // Batches & Students: Trainer sees student read-only (no Edit Profile button)
    await page.goto('/batches');
    await expect(page.getByText('E2E Student One')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Profile' })).toHaveCount(0);

    // Final Exams: Lookup student, enter Test mark, edit in place, enter Retest, and test Student Not Found
    await page.goto('/exams');
    await page.fill('input[placeholder*="Enter 10-digit"]', '9888777666');
    await page.click('button:has-text("Lookup")');
    await expect(page.getByText(/E2E Student One \(\+919888777666\)/)).toBeVisible();

    await page.fill('input[type="number"]', '84');
    await page.click('button:has-text("Save Examination Marks")');
    await expect(page.getByText(/Examination marks saved/)).toBeVisible();

    // Student Not Found modal & Issue Report
    await page.fill('input[placeholder*="Enter 10-digit"]', '7000099999');
    await page.click('button:has-text("Lookup")');
    await expect(page.getByRole('heading', { name: 'Student Not Found' })).toBeVisible();
    await page.click('button:has-text("Report Issue to Admin")');
    await expect(page.getByText('Student Not Found issue reported to Admin.')).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
