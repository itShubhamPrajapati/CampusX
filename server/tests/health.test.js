import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../src/app.js';

describe('Phase 1 Health & Error Handling Endpoints', () => {
  it('GET /api/v1/health returns 200 and standard CampusX metadata', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('CampusX API is operational');
    expect(res.body.data).toMatchObject({
      application: 'CampusX',
      tagline: 'Rent. Share. Earn. Connect.',
      status: 'ok',
    });
    expect(typeof res.body.data.timestamp).toBe('string');
    expect(res.body.data.database).toHaveProperty('isReady');
    expect(res.body.meta).toBeNull();
  });

  it('GET /api/v1/health/ready returns 503 when MongoDB is unavailable', async () => {
    const res = await request(app).get('/api/v1/health/ready');

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('DATABASE_UNAVAILABLE');
    expect(res.body.errors?.database?.isReady).toBe(false);
  });

  it('GET /api/v1/unknown-route returns 404 with standard error format', async () => {
    const res = await request(app).get('/api/v1/unknown-route');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('ROUTE_NOT_FOUND');
    expect(res.body.errors).toBeNull();
  });
});

