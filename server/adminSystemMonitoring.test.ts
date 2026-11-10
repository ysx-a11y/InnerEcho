import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from './app.js';
import { config } from './config.js';
import type { Express } from 'express';

describe('Admin System Monitoring API (/api/admin/system)', () => {
  let app: Express;
  const adminHeaders = {
    'x-admin-token': config.adminToken,
    'content-type': 'application/json',
  };

  beforeAll(async () => {
    app = await createApp();
  });

  it('rejects unauthenticated requests to /metrics with 401', async () => {
    const res = await request(app).get('/api/admin/system/metrics');
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated requests to /gc with 401', async () => {
    const res = await request(app)
      .post('/api/admin/system/gc')
      .send({});
    expect(res.status).toBe(401);
  });

  it('GET /api/admin/system/metrics returns full system & environment metrics', async () => {
    const res = await request(app)
      .get('/api/admin/system/metrics')
      .set(adminHeaders);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('timestamp');
    expect(res.body).toHaveProperty('server');

    const s = res.body.server;
    expect(typeof s.pid).toBe('number');
    expect(typeof s.uptimeSeconds).toBe('number');
    expect(typeof s.nodeVersion).toBe('string');
    expect(typeof s.v8Version).toBe('string');

    // CPU 指标
    expect(typeof s.cpu.cores).toBe('number');
    expect(typeof s.cpu.model).toBe('string');
    expect(Array.isArray(s.cpu.loadAvg)).toBe(true);

    // 内存指标
    expect(typeof s.systemMemory.totalBytes).toBe('number');
    expect(typeof s.systemMemory.usedBytes).toBe('number');
    expect(typeof s.processMemory.rss).toBe('number');
    expect(typeof s.processMemory.heapUsed).toBe('number');
    expect(['normal', 'warning', 'critical']).toContain(s.processMemory.status);

    // V8 细粒度指标
    expect(typeof s.v8Heap.heapSizeLimit).toBe('number');

    // 事件循环
    expect(typeof s.eventLoop.lagMs).toBe('number');
    expect(['healthy', 'busy', 'stalled']).toContain(s.eventLoop.status);

    // 存储与表统计
    expect(typeof s.storage.dbSizeBytes).toBe('number');
    expect(typeof s.storage.totalDossiers).toBe('number');
    expect(typeof s.storage.totalUsers).toBe('number');

    // 环境就绪门禁
    expect(['healthy', 'warning', 'critical']).toContain(s.environmentChecks.overallStatus);
    expect(['healthy', 'degraded']).toContain(s.environmentChecks.database.status);

    // 历史采样数组
    expect(Array.isArray(s.history)).toBe(true);
  });

  it('POST /api/admin/system/gc executes without fatal failure and returns diagnostic result', async () => {
    const res = await request(app)
      .post('/api/admin/system/gc')
      .set(adminHeaders)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('success');
    expect(typeof res.body.message).toBe('string');
    expect(typeof res.body.gcExecuted).toBe('boolean');
  });
});

