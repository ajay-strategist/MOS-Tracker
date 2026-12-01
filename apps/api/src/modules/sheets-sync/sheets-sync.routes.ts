import { Router } from 'express';
import { OutboxStatus, UserRole } from '@prisma/client';
import { requireAuth, requireRole } from '../../common/auth';
import { prisma } from '../../common/db';
import { NotFoundError } from '../../common/errors';
import { processOutboxBatch } from './sheets-sync.service';

export const sheetsSyncRouter = Router();
sheetsSyncRouter.use(requireAuth, requireRole(UserRole.ADMIN));

sheetsSyncRouter.get('/outbox', async (_req, res, next) => {
  try {
    const items = await prisma.googleSheetsSyncOutbox.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 100
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

sheetsSyncRouter.post('/outbox/:id/retry', async (req, res, next) => {
  try {
    const existing = await prisma.googleSheetsSyncOutbox.findUnique({
      where: { id: req.params.id }
    });
    if (!existing) {
      throw new NotFoundError('Outbox sync record not found');
    }

    const reset = await prisma.googleSheetsSyncOutbox.update({
      where: { id: existing.id },
      data: {
        status: OutboxStatus.PENDING,
        nextRetryAt: new Date(),
        lastError: null
      }
    });

    const syncResult = await processOutboxBatch();
    const latest = await prisma.googleSheetsSyncOutbox.findUnique({
      where: { id: existing.id }
    });

    res.json({ item: latest ?? reset, syncResult });
  } catch (err) {
    next(err);
  }
});
