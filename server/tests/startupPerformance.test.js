import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import {
  getRequestMetricsSnapshot,
  resetRequestMetricsForTest,
} from '../src/utils/requestMetrics.js';

describe('Startup Readiness & Request Observability Suite', () => {
  beforeEach(() => {
    resetRequestMetricsForTest();
  });

  it('returns 503 with Retry-After header on /api/v1/health/ready while MongoDB is unavailable', async () => {
    const res = await request(app).get('/api/v1/health/ready');

    expect(res.status).toBe(503);
    expect(res.headers['retry-after']).toBe('5');
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('DATABASE_UNAVAILABLE');
    expect(res.body.errors?.database?.isReady).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain('mongodb+srv://');
  });

  it('tracks health probes separately from user-facing API traffic without storing PII or secrets', async () => {
    await request(app).get('/api/v1/health');
    await request(app).get('/api/v1/health/ready');
    await request(app).get('/api/v1/colleges/public');

    const snapshot = getRequestMetricsSnapshot();
    expect(snapshot.scope).toBe('process-memory-ephemeral');
    expect(snapshot.totalRequests).toBe(3);
    expect(snapshot.healthRequests).toBe(2);
    expect(snapshot.userFacingRequests).toBe(1);
    expect(snapshot.groups.health.count).toBe(2);
    expect(snapshot.groups.health.methods.GET).toBe(2);
    expect(snapshot.groups.health.statusBuckets['2xx']).toBe(1);
    expect(snapshot.groups.health.statusBuckets['5xx']).toBe(1);
    expect(snapshot.groups.colleges.count).toBe(1);
  });
});
