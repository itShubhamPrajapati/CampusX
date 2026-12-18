import mongoose from 'mongoose';
import cron from 'node-cron';
import { env } from '../config/env.js';
import { expireStaleBookings } from '../modules/bookings/bookingExpiry.service.js';
import { expireStalePurchaseOrders } from '../modules/purchaseOrders/purchaseOrder.service.js';

let scheduledTask = null;
let isTickRunning = false;

export function startBookingExpiryJob() {
  if (env.NODE_ENV === 'test' || scheduledTask) {
    return scheduledTask;
  }

  scheduledTask = cron.schedule('* * * * *', async () => {
    if (isTickRunning || mongoose.connection.readyState !== 1) {
      return;
    }

    isTickRunning = true;
    try {
      const [bookingResult, purchaseResult] = await Promise.all([
        expireStaleBookings(),
        expireStalePurchaseOrders(),
      ]);
      if (bookingResult.expiredCount > 0) {
        console.info(`[JOB] Expired ${bookingResult.expiredCount} stale booking hold(s).`);
      }
      if (purchaseResult.expiredCount > 0) {
        console.info(
          `[JOB] Expired ${purchaseResult.expiredCount} stale purchase reservation(s).`
        );
      }
    } catch (error) {
      console.error('[JOB] Booking expiry tick failed:', error.message);
    } finally {
      isTickRunning = false;
    }
  });

  console.info('[JOB] Booking expiry scheduler started (runs every minute).');
  return scheduledTask;
}

export function stopBookingExpiryJob() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    console.info('[JOB] Booking expiry scheduler stopped.');
  }
}
