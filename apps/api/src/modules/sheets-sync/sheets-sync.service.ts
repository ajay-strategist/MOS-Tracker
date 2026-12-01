import { google } from 'googleapis';
import { OutboxStatus, Prisma } from '@prisma/client';
import { prisma } from '../../common/db';
import { logger } from '../../common/logger';
import { getEnv } from '../../config/env';

export interface SheetRowPayload {
  stableRecordId: string;
  studentUuid: string;
  phoneNormalized: string;
  studentName: string;
  collegeId: string;
  courseId: string;
  parentBatchId: string | null;
  subBatchId: string;
  collegeRegistrationNumber: string | null;
  examDate: string;
  proctor: string;
  attemptType: string;
  voucherId: string | null;
  examName: string | null;
  subjectName: string | null;
  marksObtained: string;
  maxMarks: string | null;
  updatedAt: string;
}

export interface GoogleSheetsTarget {
  upsertRow(payload: SheetRowPayload): Promise<void>;
}

export class MockGoogleSheetsTarget implements GoogleSheetsTarget {
  public readonly syncedRows = new Map<string, SheetRowPayload>();
  public shouldFail = false;

  async upsertRow(payload: SheetRowPayload): Promise<void> {
    if (this.shouldFail) {
      throw new Error('Simulated Google Sheets API failure');
    }
    this.syncedRows.set(payload.stableRecordId, payload);
  }
}

export class LiveGoogleSheetsTarget implements GoogleSheetsTarget {
  constructor(
    private readonly spreadsheetId: string,
    private readonly tabName: string,
    private readonly clientEmail: string,
    private readonly privateKey: string
  ) {}

  async upsertRow(payload: SheetRowPayload): Promise<void> {
    const auth = new google.auth.JWT({
      email: this.clientEmail,
      key: this.privateKey.replace(/\\n/g, '\n'),
      scopes: ['https://www.googleapis.com/auth/spreadsheets']
    });
    const sheets = google.sheets({ version: 'v4', auth });

    const existingRes = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: `${this.tabName}!A:A`
    });

    const columnA = existingRes.data.values ?? [];
    const rowIndex = columnA.findIndex((row) => row[0] === payload.stableRecordId);

    const rowValues = [
      payload.stableRecordId,
      payload.studentUuid,
      payload.phoneNormalized,
      payload.studentName,
      payload.collegeId,
      payload.courseId,
      payload.parentBatchId ?? '',
      payload.subBatchId,
      payload.collegeRegistrationNumber ?? '',
      payload.examDate,
      payload.proctor,
      payload.attemptType,
      payload.voucherId ?? '',
      payload.examName ?? '',
      payload.subjectName ?? '',
      payload.marksObtained,
      payload.maxMarks ?? '',
      payload.updatedAt
    ];

    if (rowIndex >= 0) {
      const sheetRowNumber = rowIndex + 1;
      await sheets.spreadsheets.values.update({
        spreadsheetId: this.spreadsheetId,
        range: `${this.tabName}!A${sheetRowNumber}:R${sheetRowNumber}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [rowValues] }
      });
    } else {
      await sheets.spreadsheets.values.append({
        spreadsheetId: this.spreadsheetId,
        range: `${this.tabName}!A:R`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [rowValues] }
      });
    }
  }
}

export class AppsScriptGoogleSheetsTarget implements GoogleSheetsTarget {
  constructor(
    private readonly webAppUrl: string,
    private readonly secret: string
  ) {}

  async upsertRow(payload: SheetRowPayload): Promise<void> {
    const res = await fetch(this.webAppUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: this.secret, payload }),
      redirect: 'follow'
    });
    if (!res.ok) {
      throw new Error(`Apps Script HTTP ${res.status}`);
    }
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!data.ok) {
      throw new Error(`Apps Script error: ${data.error ?? 'Unknown error'}`);
    }
  }
}

export const defaultMockSheetsTarget = new MockGoogleSheetsTarget();

export function createGoogleSheetsTarget(): GoogleSheetsTarget {
  const env = getEnv();
  if (env.GOOGLE_SHEETS_MODE === 'apps_script') {
    if (!env.GOOGLE_APPS_SCRIPT_URL || !env.GOOGLE_APPS_SCRIPT_SECRET) {
      throw new Error('GOOGLE_APPS_SCRIPT_URL and GOOGLE_APPS_SCRIPT_SECRET are required when GOOGLE_SHEETS_MODE=apps_script');
    }
    return new AppsScriptGoogleSheetsTarget(
      env.GOOGLE_APPS_SCRIPT_URL,
      env.GOOGLE_APPS_SCRIPT_SECRET
    );
  }
  if (env.GOOGLE_SHEETS_MODE === 'live') {
    if (
      !env.GOOGLE_SHEETS_SPREADSHEET_ID ||
      !env.GOOGLE_SERVICE_ACCOUNT_EMAIL ||
      !env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
    ) {
      throw new Error('Google Sheets live credentials are incomplete');
    }
    return new LiveGoogleSheetsTarget(
      env.GOOGLE_SHEETS_SPREADSHEET_ID,
      env.GOOGLE_SHEETS_TAB_NAME,
      env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
    );
  }
  return defaultMockSheetsTarget;
}

export async function processOutboxBatch(
  target: GoogleSheetsTarget = createGoogleSheetsTarget(),
  batchSize = 10
): Promise<{ processed: number; succeeded: number; failed: number }> {
  const maxRetries = getEnv().OUTBOX_MAX_RETRIES;

  const now = new Date();
  const staleCutoff = new Date(now.getTime() - 5 * 60 * 1000);

  const jobs = await prisma.$transaction(async (tx) => {
    const claimed = await tx.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`
        SELECT id FROM google_sheets_sync_outbox
        WHERE (
          status = 'PENDING'
          OR (status = 'PROCESSING' AND updated_at < ${staleCutoff})
        )
          AND next_retry_at <= ${now}
        ORDER BY created_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `
    );

    if (claimed.length === 0) return [];
    const ids = claimed.map((c) => c.id);

    await tx.googleSheetsSyncOutbox.updateMany({
      where: { id: { in: ids } },
      data: { status: OutboxStatus.PROCESSING }
    });

    return tx.googleSheetsSyncOutbox.findMany({ where: { id: { in: ids } } });
  });

  let succeeded = 0;
  let failed = 0;

  for (const job of jobs) {
    try {
      await target.upsertRow(job.payload as unknown as SheetRowPayload);
      await prisma.googleSheetsSyncOutbox.update({
        where: { id: job.id },
        data: {
          status: OutboxStatus.SYNCED,
          syncedAt: new Date(),
          lastError: null
        }
      });
      succeeded++;
    } catch (err) {
      const nextRetryCount = job.retryCount + 1;
      const isExhausted = nextRetryCount >= maxRetries;
      const backoffSeconds = Math.min(300, Math.pow(2, nextRetryCount) * 5);
      const nextRetryAt = new Date(Date.now() + backoffSeconds * 1000);
      const errorMessage = err instanceof Error ? err.message : 'Unknown Google Sheets error';

      await prisma.googleSheetsSyncOutbox.update({
        where: { id: job.id },
        data: {
          status: isExhausted ? OutboxStatus.FAILED : OutboxStatus.PENDING,
          retryCount: nextRetryCount,
          nextRetryAt,
          lastError: errorMessage
        }
      });
      logger.warn({ outboxId: job.id, retryCount: nextRetryCount, errorMessage }, 'Google Sheets sync failed');
      failed++;
    }
  }

  return { processed: jobs.length, succeeded, failed };
}
