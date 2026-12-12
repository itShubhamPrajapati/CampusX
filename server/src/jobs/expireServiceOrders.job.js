import mongoose from 'mongoose';
import cron from 'node-cron';
import { env } from '../config/env.js';
import { expireStaleServiceOrders } from '../modules/serviceOrders/serviceOrderExpiry.service.js';

let scheduledTask = null;
let isTickRunning = false;

export function startServiceOrderExpiryJob() {
  if (env.NODE_ENV === 'test' || scheduledTask) {
    return scheduledTask;
  }

  scheduledTask = cron.schedule('* * * * *', async () => {
    if (isTickRunning || mongoose.connection.readyState !== 1) {
      return;
    }

    isTickRunning = true;
    try {
      const result = await expireStaleServiceOrders();
      if (result.expiredCount > 0) {
        console.info(`[JOB] Expired ${result.expiredCount} stale service order hold(s).`);
      }
    } catch (error) {
      console.error('[JOB] Service order expiry tick failed:', error.message);
    } finally {
      isTickRunning = false;
    }
  });

  console.info('[JOB] Service order expiry scheduler started (runs every minute).');
  return scheduledTask;
}

export function stopServiceOrderExpiryJob() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    console.info('[JOB] Service order expiry scheduler stopped.');
  }
}
