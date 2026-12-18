import http from 'node:http';
import app from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { startBookingExpiryJob, stopBookingExpiryJob } from './jobs/expireBookings.job.js';
import {
  startServiceOrderExpiryJob,
  stopServiceOrderExpiryJob,
} from './jobs/expireServiceOrders.job.js';
import {
  startRetentionCleanupJob,
  stopRetentionCleanupJob,
} from './jobs/retentionCleanup.job.js';
import { seedConfiguredCollege } from './modules/colleges/college.service.js';
import { initSocketServer } from './realtime/socket.js';
import {
  startRequestMetricsReporter,
  stopRequestMetricsReporter,
} from './utils/requestMetrics.js';

const server = http.createServer(app);
server.requestTimeout = 30000;
server.headersTimeout = 35000;
server.keepAliveTimeout = 65000;

const io = initSocketServer(server);
let isShuttingDown = false;

async function bootstrap() {
  const processStartAt = Date.now();
  const dbResult = await connectDatabase();

  if (dbResult.connected) {
    try {
      await seedConfiguredCollege();
    } catch (seedError) {
      console.warn('[SEED] College seed warning:', seedError.message);
    }
    startBookingExpiryJob();
    startServiceOrderExpiryJob();
    startRetentionCleanupJob();
  }

  startRequestMetricsReporter();

  server.listen(env.PORT, () => {
    console.info(
      `[SERVER] CampusX API listening on http://localhost:${env.PORT} (${env.NODE_ENV}, boot=${Date.now() - processStartAt}ms, dbReady=${dbResult.connected})`
    );
  });
}

async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.info(`[SERVER] Received ${signal}. Closing server gracefully...`);
  stopBookingExpiryJob();
  stopServiceOrderExpiryJob();
  stopRetentionCleanupJob();
  stopRequestMetricsReporter();

  const forcedExitTimer = setTimeout(() => {
    console.error('[SERVER] Graceful shutdown timeout elapsed; forcing exit.');
    process.exit(1);
  }, 10000);
  forcedExitTimer.unref();

  try {
    io.close();
  } catch (err) {
    console.warn('[SERVER] Socket shutdown warning:', err?.message);
  }

  server.close(async () => {
    try {
      await disconnectDatabase();
    } finally {
      clearTimeout(forcedExitTimer);
      process.exit(exitCode);
    }
  });

  if (typeof server.closeIdleConnections === 'function') {
    server.closeIdleConnections();
  }
}

process.on('SIGINT', () => shutdown('SIGINT', 0));
process.on('SIGTERM', () => shutdown('SIGTERM', 0));
process.on('unhandledRejection', (reason) => {
  console.error('[SERVER] Unhandled promise rejection:', reason?.message || String(reason));
});
process.on('uncaughtException', (error) => {
  console.error('[SERVER] Uncaught exception:', error?.message || String(error));
  shutdown('uncaughtException', 1);
});

bootstrap().catch((error) => {
  console.error('[SERVER] Fatal startup error:', error.message);
  process.exit(1);
});

