import mongoose from 'mongoose';
import cron from 'node-cron';
import { env } from '../config/env.js';
import { runRetentionEvaluation } from '../modules/privacy/retention.service.js';

let scheduledTask = null;
let isTickRunning = false;

export function startRetentionCleanupJob() {
  if (env.NODE_ENV === 'test' || !env.DPDP_AUTO_RETENTION_JOB_ENABLED || scheduledTask) {
    return scheduledTask;
  }

  // Run once daily at 02:15 server time
  scheduledTask = cron.schedule('15 2 * * *', async () => {
    if (isTickRunning || mongoose.connection.readyState !== 1) {
      return;
    }

    isTickRunning = true;
    try {
      const result = await runRetentionEvaluation({
        dryRun: false,
        trigger: 'SCHEDULED',
      });
      console.info(`[JOB] DPDP scheduled retention evaluation completed (${result.runId}).`);
    } catch (error) {
      console.error('[JOB] DPDP retention evaluation failed:', error?.message);
    } finally {
      isTickRunning = false;
    }
  });

  console.info('[JOB] DPDP retention cleanup scheduler started (daily at 02:15).');
  return scheduledTask;
}

export function stopRetentionCleanupJob() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    console.info('[JOB] DPDP retention cleanup scheduler stopped.');
  }
}
