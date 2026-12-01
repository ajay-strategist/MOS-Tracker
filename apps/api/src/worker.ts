import { prisma } from './common/db';
import { logger } from './common/logger';
import { getEnv } from './config/env';
import { syncFlowdeskReferenceData } from './modules/flowdesk/flowdesk.service';
import { processOutboxBatch } from './modules/sheets-sync/sheets-sync.service';

const env = getEnv();
let running = true;
let cycle = 0;

async function runWorkerLoop() {
  logger.info({ pollIntervalMs: env.WORKER_POLL_INTERVAL_MS }, 'MOS Tracker Background Worker started');

  while (running) {
    try {
      const outboxResult = await processOutboxBatch();
      if (outboxResult.processed > 0) {
        logger.info(outboxResult, 'Processed Google Sheets outbox batch');
      }

      // Periodically reconcile Flowdesk reference data every 60 cycles (~5 mins at 5s interval)
      if (cycle % 60 === 0) {
        await syncFlowdeskReferenceData().catch((err) => {
          logger.warn({ err }, 'Scheduled Flowdesk reference sync failed');
        });
      }
      cycle++;
    } catch (err) {
      logger.error({ err }, 'Worker cycle error');
    }

    await new Promise((resolve) => setTimeout(resolve, env.WORKER_POLL_INTERVAL_MS));
  }
}

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down Background Worker');
  running = false;
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

runWorkerLoop().catch((err) => {
  logger.fatal({ err }, 'Worker crashed');
  process.exit(1);
});
