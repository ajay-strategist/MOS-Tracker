import cookieParser from 'cookie-parser';
import cors from 'cors';
import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { Prisma } from '@prisma/client';
import { requireCsrfForCookies } from './common/auth';
import { prisma } from './common/db';
import { AppError, UnauthorizedError } from './common/errors';
import { logger } from './common/logger';
import { getEnv } from './config/env';
import { attendanceRouter } from './modules/attendance/attendance.routes';
import { authRouter } from './modules/auth/auth.routes';
import { examsRouter } from './modules/exams/exams.routes';
import { flowdeskRouter } from './modules/flowdesk/flowdesk.routes';
import { syncFlowdeskReferenceData } from './modules/flowdesk/flowdesk.service';
import { importsRouter } from './modules/imports/imports.routes';
import { parentBatchesRouter } from './modules/parent-batches/parent-batches.routes';
import { sheetsSyncRouter } from './modules/sheets-sync/sheets-sync.routes';
import { processOutboxBatch } from './modules/sheets-sync/sheets-sync.service';
import { studentsRouter } from './modules/students/students.routes';

export function createApp() {
  const env = getEnv();
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(requireCsrfForCookies);

  if (env.NODE_ENV !== 'test') {
    app.use(
      '/api/v1/auth/login',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 30,
        standardHeaders: true,
        legacyHeaders: false
      })
    );
  }

  app.get('/api/v1/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', service: 'mos-tracker-api', db: 'connected' });
    } catch {
      res.status(503).json({ status: 'error', service: 'mos-tracker-api', db: 'disconnected' });
    }
  });

  app.post('/api/v1/internal/worker/tick', async (req, res, next) => {
    try {
      const configuredSecret = getEnv().WORKER_CRON_SECRET;
      const providedSecret = req.headers['x-worker-secret'];
      if (
        !configuredSecret ||
        typeof providedSecret !== 'string' ||
        providedSecret.length !== configuredSecret.length ||
        !crypto.timingSafeEqual(Buffer.from(providedSecret), Buffer.from(configuredSecret))
      ) {
        throw new UnauthorizedError('Invalid or missing worker cron secret');
      }

      const outbox = await processOutboxBatch();
      let flowdeskStatus = 'ok';
      try {
        await syncFlowdeskReferenceData();
      } catch (err) {
        flowdeskStatus = err instanceof Error ? err.message : 'failed';
      }

      res.json({ ok: true, outbox, flowdeskStatus });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/flowdesk', flowdeskRouter);
  app.use('/api/v1/parent-batches', parentBatchesRouter);
  app.use('/api/v1/students', studentsRouter);
  app.use('/api/v1/imports', importsRouter);
  app.use('/api/v1/attendance', attendanceRouter);
  app.use('/api/v1/exams', examsRouter);
  app.use('/api/v1/sheets-sync', sheetsSyncRouter);

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          details: err.details
        }
      });
      return;
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'A conflicting record already exists (unique constraint violation)'
        }
      });
      return;
    }

    logger.error({ err }, 'Unhandled API error');
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred'
      }
    });
  });

  return app;
}
